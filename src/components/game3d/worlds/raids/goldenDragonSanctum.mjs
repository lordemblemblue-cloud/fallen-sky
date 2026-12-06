/* global document */
import { brickWallShellQuads, createRaidCollisionShell, createRaidLightPool, mergeStaticMeshes, PAGE_LIGHT_SCALE } from './raidSceneKit.mjs';

// The owner's fallen_sky_the_golden_dragon_sanctum_fixed.html (2026-12-05 upload, "FALLEN SKY — The Golden Dragon
// Sanctum") as a boss raid reached from the menu (owner: "It is an actual dungeon, which is a boss raid ... something
// you teleport to that can be accessed from the menu, but for right now, it just need to be integrated").
//
// The page's own code builds it: its ProceduralArtFactory (sumi-e stone tiles, Greek meander borders, gold and silver
// trim, mythology reliefs, the celestial seal) and its builder methods for all eleven zones, copied unchanged, from the
// natural cave entrance down the Z-staircase, Hallway A and its secret vault, the crystal cavern, the T-junction, the
// lunar shrine, the ceremonial chamber, Hallway B, the boss checkpoint and gate, to the 55 m sanctum and the dragon's
// resting platform. Its walkable floor zones and blockers (buildCollisionGeometry, evaluateWalkableHeight,
// isDynamicBlocked), the secret door, the seal states, the boss test barrier and the E interactions are the page's.
// Changed for the game, nothing else:
// - the renderer, camera, orbit controls, avatar, HUD, minimap and input are the game's;
// - the seal's GLSL shader is a standard material pulsed per frame (WebGPU and WebGL draw it the same way);
// - the page's ~45 point lights become a pool of 10 lights that follow the nearest torches (each light costs every
//   pixel; the page's intensities are scaled for three r171's physical light units);
// - the page's thousands of separate bricks, seams and tiles are merged by material and 40 m cell into compact meshes;
// - the wavy wall bricks keep their shape with one bevel step instead of two (the 1.2 cm bevel reads the same; the
//   page's 16,800 bricks were 4.5 million triangles, now about 3 million);
// - an invisible shell of the page's floor zones, walls and ceilings for the game's camera, aim and ceiling rays;
// - the page's brick walls block the player (the page moves its hero by floor zones alone, and some zones touch
//   through a wall: Hallway A and the secret vault meet all along the vault's wall, so the page walks through it);
// - a few blockers the page's free camera did not need: the sanctum's oval wall, its columns and statues, the
//   ceremonial chamber's columns, the vault's dais tiers as steps and its chests.

export function createGoldenDragonSanctum(THREE, scene) {
    class ProceduralArtFactory {
        constructor() {
            this.anisotropy = 4;
        }

        seededRandom(seed) {
            let s = seed % 2147483647;
            if (s <= 0) s += 2147483646;
            return () => (s = (s * 16807) % 2147483647) / 2147483647;
        }

        applyColorEncoding(tex) {
            if (THREE.sRGBEncoding !== undefined) tex.encoding = THREE.sRGBEncoding;
            tex.colorSpace = THREE.SRGBColorSpace;
            return tex;
        }

        paintStoneBase(dCtx, bCtx, size, seed, tint = [155, 118, 78]) {
            const rand = this.seededRandom(seed);
            const [rBase, gBase, bBase] = tint;

            dCtx.fillStyle = `rgb(${rBase}, ${gBase}, ${bBase})`;
            dCtx.fillRect(0, 0, size, size);

            bCtx.fillStyle = 'rgb(128, 128, 128)';
            bCtx.fillRect(0, 0, size, size);

            for (let i = 0; i < 420; i++) {
                const x = rand() * size;
                const y = rand() * size;
                const rad = 2 + rand() * 14;
                const delta = (rand() - 0.5) * 44;

                dCtx.fillStyle = `rgba(${Math.min(255, Math.max(0, rBase + delta))}, ${Math.min(255, Math.max(0, gBase + delta * 0.85))}, ${Math.min(255, Math.max(0, bBase + delta * 0.7))}, 0.14)`;
                dCtx.beginPath();
                dCtx.arc(x, y, rad, 0, Math.PI * 2);
                dCtx.fill();

                const bVal = Math.min(255, Math.max(0, 128 + delta * 1.4));
                bCtx.fillStyle = `rgba(${bVal}, ${bVal}, ${bVal}, 0.16)`;
                bCtx.beginPath();
                bCtx.arc(x, y, rad * 0.9, 0, Math.PI * 2);
                bCtx.fill();
            }

            for (let c = 0; c < 14; c++) {
                let cx = rand() * size;
                let cy = rand() * size;
                dCtx.strokeStyle = 'rgba(32, 22, 14, 0.35)';
                bCtx.strokeStyle = 'rgba(45, 45, 45, 0.55)';
                dCtx.lineWidth = 1.2;
                bCtx.lineWidth = 1.8;
                dCtx.beginPath();
                bCtx.beginPath();
                dCtx.moveTo(cx, cy);
                bCtx.moveTo(cx, cy);
                for (let s = 0; s < 5; s++) {
                    cx += (rand() - 0.5) * 42;
                    cy += (rand() - 0.5) * 42;
                    dCtx.lineTo(cx, cy);
                    bCtx.lineTo(cx, cy);
                }
                dCtx.stroke();
                bCtx.stroke();
            }
        }

        drawGreekMeanderBorder(dCtx, bCtx, size) {
            const margin = 18;
            const step = 28;
            dCtx.strokeStyle = 'rgba(20, 16, 12, 0.78)';
            bCtx.strokeStyle = 'rgb(70, 70, 70)';
            dCtx.lineWidth = 4;
            bCtx.lineWidth = 5;

            dCtx.strokeRect(margin, margin, size - margin * 2, size - margin * 2);
            bCtx.strokeRect(margin, margin, size - margin * 2, size - margin * 2);

            const drawKeyStrip = (x0, y0, len, horizontal) => {
                for (let pos = 0; pos < len - step; pos += step) {
                    dCtx.beginPath();
                    bCtx.beginPath();
                    if (horizontal) {
                        const x = x0 + pos;
                        dCtx.moveTo(x, y0 + 12);
                        dCtx.lineTo(x + 18, y0 + 12);
                        dCtx.lineTo(x + 18, y0 + 4);
                        dCtx.lineTo(x + 8, y0 + 4);
                        dCtx.lineTo(x + 8, y0 + 9);
                        bCtx.moveTo(x, y0 + 12);
                        bCtx.lineTo(x + 18, y0 + 12);
                        bCtx.lineTo(x + 18, y0 + 4);
                        bCtx.lineTo(x + 8, y0 + 4);
                        bCtx.lineTo(x + 8, y0 + 9);
                    } else {
                        const y = y0 + pos;
                        dCtx.moveTo(x0 + 12, y);
                        dCtx.lineTo(x0 + 12, y + 18);
                        dCtx.lineTo(x0 + 4, y + 18);
                        dCtx.lineTo(x0 + 4, y + 8);
                        dCtx.lineTo(x0 + 9, y + 8);
                        bCtx.moveTo(x0 + 12, y);
                        bCtx.lineTo(x0 + 12, y + 18);
                        bCtx.lineTo(x0 + 4, y + 18);
                        bCtx.lineTo(x0 + 4, y + 8);
                        bCtx.lineTo(x0 + 9, y + 8);
                    }
                    dCtx.stroke();
                    bCtx.stroke();
                }
            };

            drawKeyStrip(margin + 6, margin + 2, size - margin * 2 - 12, true);
            drawKeyStrip(margin + 6, size - margin - 18, size - margin * 2 - 12, true);
            drawKeyStrip(margin + 2, margin + 6, size - margin * 2 - 12, false);
            drawKeyStrip(size - margin - 18, margin + 6, size - margin * 2 - 12, false);
        }

        drawSumiMotif(dCtx, bCtx, size, variant) {
            dCtx.save();
            bCtx.save();
            dCtx.strokeStyle = 'rgba(18, 15, 13, 0.85)';
            dCtx.fillStyle = 'rgba(18, 15, 13, 0.82)';
            bCtx.strokeStyle = 'rgb(82, 82, 82)';
            bCtx.fillStyle = 'rgb(82, 82, 82)';

            if (variant === 0) {
                for (let w = 0; w < 4; w++) {
                    dCtx.lineWidth = 10 - w * 1.8;
                    bCtx.lineWidth = 10 - w * 1.8;
                    dCtx.beginPath();
                    bCtx.beginPath();
                    dCtx.moveTo(75, size - 95 - w * 22);
                    bCtx.moveTo(75, size - 95 - w * 22);
                    dCtx.bezierCurveTo(180, size - 230 - w * 24, 300, 120 + w * 15, 365 - w * 14, 185 + w * 18);
                    bCtx.bezierCurveTo(180, size - 230 - w * 24, 300, 120 + w * 15, 365 - w * 14, 185 + w * 18);
                    dCtx.stroke();
                    bCtx.stroke();
                }
            } else if (variant === 1) {
                [190, 295].forEach((bx, idx) => {
                    dCtx.lineWidth = 11 - idx * 2;
                    bCtx.lineWidth = 11 - idx * 2;
                    dCtx.beginPath();
                    bCtx.beginPath();
                    dCtx.moveTo(bx, size - 75);
                    dCtx.lineTo(bx + 18, 85);
                    bCtx.moveTo(bx, size - 75);
                    bCtx.lineTo(bx + 18, 85);
                    dCtx.stroke();
                    bCtx.stroke();

                    for (let n = 130; n < size - 100; n += 75) {
                        dCtx.beginPath();
                        dCtx.moveTo(bx - 6, n);
                        dCtx.lineTo(bx + 16, n - 4);
                        dCtx.stroke();

                        dCtx.beginPath();
                        dCtx.ellipse(bx + 36, n - 18, 28, 5, -0.45, 0, Math.PI * 2);
                        dCtx.fill();
                    }
                });
            } else if (variant === 2) {
                const cx = size / 2;
                const cy = size / 2;
                dCtx.lineWidth = 7;
                bCtx.lineWidth = 8;
                dCtx.beginPath();
                bCtx.beginPath();
                dCtx.ellipse(cx, cy - 35, 34, 48, 0, 0, Math.PI * 2);
                bCtx.ellipse(cx, cy - 35, 34, 48, 0, 0, Math.PI * 2);
                dCtx.moveTo(cx - 58, cy + 16);
                dCtx.lineTo(cx + 58, cy + 16);
                dCtx.moveTo(cx, cy + 13);
                dCtx.lineTo(cx, cy + 110);
                bCtx.moveTo(cx - 58, cy + 16);
                bCtx.lineTo(cx + 58, cy + 16);
                bCtx.moveTo(cx, cy + 13);
                bCtx.lineTo(cx, cy + 110);
                dCtx.stroke();
                bCtx.stroke();
            } else {
                dCtx.lineWidth = 14;
                bCtx.lineWidth = 14;
                dCtx.beginPath();
                bCtx.beginPath();
                dCtx.arc(size / 2, size / 2, 118, 0.2, Math.PI * 1.92);
                bCtx.arc(size / 2, size / 2, 118, 0.2, Math.PI * 1.92);
                dCtx.stroke();
                bCtx.stroke();

                dCtx.beginPath();
                dCtx.moveTo(145, 315);
                dCtx.lineTo(228, 195);
                dCtx.lineTo(272, 248);
                dCtx.lineTo(318, 182);
                dCtx.lineTo(372, 315);
                dCtx.closePath();
                dCtx.fillStyle = 'rgba(22, 18, 15, 0.48)';
                dCtx.fill();
            }
            dCtx.restore();
            bCtx.restore();
        }

        createTileMaterial(variant, customTint = null) {
            const size = 512;
            const diffCanvas = document.createElement('canvas');
            const bumpCanvas = document.createElement('canvas');
            diffCanvas.width = bumpCanvas.width = size;
            diffCanvas.height = bumpCanvas.height = size;

            const dCtx = diffCanvas.getContext('2d');
            const bCtx = bumpCanvas.getContext('2d');

            const tints = [
                [164, 126, 82],
                [148, 110, 72],
                [172, 134, 88],
                [138, 102, 66]
            ];
            const chosenTint = customTint || tints[variant % tints.length];
            this.paintStoneBase(dCtx, bCtx, size, 100 + variant * 37, chosenTint);
            this.drawGreekMeanderBorder(dCtx, bCtx, size);
            this.drawSumiMotif(dCtx, bCtx, size, variant % 4);

            dCtx.strokeStyle = 'rgba(24, 18, 12, 0.65)';
            dCtx.lineWidth = 2.2;
            [54, size - 54].forEach((cx) => {
                [54, size - 54].forEach((cy) => {
                    dCtx.beginPath();
                    dCtx.arc(cx, cy, 12, 0, Math.PI * 2);
                    dCtx.moveTo(cx - 8, cy);
                    dCtx.lineTo(cx + 8, cy);
                    dCtx.moveTo(cx, cy - 8);
                    dCtx.lineTo(cx, cy + 8);
                    dCtx.stroke();
                });
            });

            const map = this.applyColorEncoding(new THREE.CanvasTexture(diffCanvas));
            const bumpMap = new THREE.CanvasTexture(bumpCanvas);
            map.anisotropy = this.anisotropy;
            bumpMap.anisotropy = this.anisotropy;

            return new THREE.MeshPhysicalMaterial({
                map,
                bumpMap,
                bumpScale: 0.08,
                roughness: 0.24,
                metalness: 0.08,
                clearcoat: 0.95,
                clearcoatRoughness: 0.06,
                reflectivity: 0.9
            });
        }

        createInstancedSanctumTileMaterial() {
            const size = 512;
            const diffCanvas = document.createElement('canvas');
            const bumpCanvas = document.createElement('canvas');
            diffCanvas.width = bumpCanvas.width = size;
            diffCanvas.height = bumpCanvas.height = size;

            const dCtx = diffCanvas.getContext('2d');
            const bCtx = bumpCanvas.getContext('2d');

            this.paintStoneBase(dCtx, bCtx, size, 412, [215, 210, 202]);
            this.drawGreekMeanderBorder(dCtx, bCtx, size);
            this.drawSumiMotif(dCtx, bCtx, size, 3);

            dCtx.strokeStyle = 'rgba(218, 168, 62, 0.85)';
            dCtx.lineWidth = 8;
            dCtx.strokeRect(6, 6, size - 12, size - 12);

            const map = this.applyColorEncoding(new THREE.CanvasTexture(diffCanvas));
            const bumpMap = new THREE.CanvasTexture(bumpCanvas);
            map.anisotropy = this.anisotropy;
            bumpMap.anisotropy = this.anisotropy;

            return new THREE.MeshPhysicalMaterial({
                map,
                bumpMap,
                bumpScale: 0.075,
                roughness: 0.25,
                metalness: 0.1,
                clearcoat: 0.92,
                clearcoatRoughness: 0.07,
                reflectivity: 0.88
            });
        }

        createResinCoatMaterial() {
            const size = 512;
            const canvas = document.createElement('canvas');
            canvas.width = canvas.height = size;
            const ctx = canvas.getContext('2d');

            ctx.fillStyle = 'rgba(255, 248, 230, 0.08)';
            ctx.fillRect(0, 0, size, size);

            const rand = this.seededRandom(999);
            for (let i = 0; i < 420; i++) {
                const x = rand() * size;
                const y = rand() * size;
                const r = 0.6 + rand() * 1.8;
                ctx.fillStyle = rand() > 0.25 ? 'rgba(255, 215, 100, 0.75)' : 'rgba(235, 245, 255, 0.65)';
                ctx.beginPath();
                ctx.arc(x, y, r, 0, Math.PI * 2);
                ctx.fill();
            }

            const map = this.applyColorEncoding(new THREE.CanvasTexture(canvas));
            map.wrapS = map.wrapT = THREE.RepeatWrapping;
            map.repeat.set(6, 36);

            return new THREE.MeshPhysicalMaterial({
                map,
                color: new THREE.Color('#fff9eb'),
                transparent: true,
                opacity: 0.26,
                roughness: 0.04,
                metalness: 0.12,
                clearcoat: 1.0,
                clearcoatRoughness: 0.03,
                reflectivity: 1.0,
                depthWrite: false
            });
        }

        createCleanBrickMaterial(variant) {
            const size = 512;
            const diffCanvas = document.createElement('canvas');
            const bumpCanvas = document.createElement('canvas');
            diffCanvas.width = bumpCanvas.width = size;
            diffCanvas.height = bumpCanvas.height = size;

            const dCtx = diffCanvas.getContext('2d');
            const bCtx = bumpCanvas.getContext('2d');

            const tints = [
                [132, 96, 62],
                [115, 82, 54],
                [146, 108, 70],
                [98, 72, 48]
            ];
            this.paintStoneBase(dCtx, bCtx, size, 500 + variant * 53, tints[variant % tints.length]);

            const map = this.applyColorEncoding(new THREE.CanvasTexture(diffCanvas));
            const bumpMap = new THREE.CanvasTexture(bumpCanvas);
            map.anisotropy = this.anisotropy;
            bumpMap.anisotropy = this.anisotropy;

            return new THREE.MeshStandardMaterial({
                map,
                bumpMap,
                bumpScale: 0.08,
                roughness: 0.86,
                metalness: 0.06
            });
        }

        createGoldTrimMaterial() {
            const size = 256;
            const diffCanvas = document.createElement('canvas');
            const bumpCanvas = document.createElement('canvas');
            diffCanvas.width = bumpCanvas.width = size;
            diffCanvas.height = bumpCanvas.height = size;
            const dCtx = diffCanvas.getContext('2d');
            const bCtx = bumpCanvas.getContext('2d');

            const grad = dCtx.createLinearGradient(0, 0, size, size);
            grad.addColorStop(0, '#c89226');
            grad.addColorStop(0.5, '#f6cf65');
            grad.addColorStop(1, '#9e6b14');
            dCtx.fillStyle = grad;
            dCtx.fillRect(0, 0, size, size);

            bCtx.fillStyle = '#808080';
            bCtx.fillRect(0, 0, size, size);

            dCtx.strokeStyle = 'rgba(110, 73, 10, 0.45)';
            bCtx.strokeStyle = '#d8d8d8';
            dCtx.lineWidth = 2;
            bCtx.lineWidth = 3;
            for (let y = 16; y < size; y += 32) {
                dCtx.beginPath();
                bCtx.beginPath();
                dCtx.moveTo(0, y);
                dCtx.lineTo(size, y);
                bCtx.moveTo(0, y);
                bCtx.lineTo(size, y);
                dCtx.stroke();
                bCtx.stroke();
            }

            const rand = this.seededRandom(303);
            for (let s = 0; s < 36; s++) {
                const sx = rand() * size;
                const sy = rand() * size;
                dCtx.strokeStyle = 'rgba(65, 42, 8, 0.28)';
                dCtx.lineWidth = 1;
                dCtx.beginPath();
                dCtx.moveTo(sx, sy);
                dCtx.lineTo(sx + (rand() - 0.5) * 38, sy + (rand() - 0.5) * 14);
                dCtx.stroke();
            }

            const map = this.applyColorEncoding(new THREE.CanvasTexture(diffCanvas));
            const bumpMap = new THREE.CanvasTexture(bumpCanvas);
            [map, bumpMap].forEach(t => {
                t.wrapS = t.wrapT = THREE.RepeatWrapping;
                t.repeat.set(3, 1);
            });

            return new THREE.MeshStandardMaterial({
                map,
                bumpMap,
                bumpScale: 0.04,
                color: new THREE.Color('#ffd36b'),
                metalness: 0.88,
                roughness: 0.24
            });
        }

        createSilverTrimMaterial() {
            const size = 256;
            const diffCanvas = document.createElement('canvas');
            const bumpCanvas = document.createElement('canvas');
            diffCanvas.width = bumpCanvas.width = size;
            diffCanvas.height = bumpCanvas.height = size;
            const dCtx = diffCanvas.getContext('2d');
            const bCtx = bumpCanvas.getContext('2d');

            const grad = dCtx.createLinearGradient(0, 0, size, size);
            grad.addColorStop(0, '#9aa3ad');
            grad.addColorStop(0.5, '#eef2f6');
            grad.addColorStop(1, '#6c757d');
            dCtx.fillStyle = grad;
            dCtx.fillRect(0, 0, size, size);

            bCtx.fillStyle = '#808080';
            bCtx.fillRect(0, 0, size, size);

            dCtx.strokeStyle = '#495057';
            bCtx.strokeStyle = '#ffffff';
            dCtx.lineWidth = 2.5;
            bCtx.lineWidth = 3.5;
            for (let y = 24; y < size; y += 48) {
                dCtx.beginPath();
                bCtx.beginPath();
                dCtx.moveTo(0, y);
                dCtx.lineTo(size, y);
                bCtx.moveTo(0, y);
                bCtx.lineTo(size, y);
                dCtx.stroke();
                bCtx.stroke();
            }

            const map = this.applyColorEncoding(new THREE.CanvasTexture(diffCanvas));
            const bumpMap = new THREE.CanvasTexture(bumpCanvas);
            [map, bumpMap].forEach(t => {
                t.wrapS = t.wrapT = THREE.RepeatWrapping;
                t.repeat.set(3, 1);
            });

            return new THREE.MeshStandardMaterial({
                map,
                bumpMap,
                bumpScale: 0.035,
                color: new THREE.Color('#e2e8f0'),
                metalness: 0.9,
                roughness: 0.22
            });
        }

        createMortarMaterial() {
            const size = 256;
            const canvas = document.createElement('canvas');
            canvas.width = canvas.height = size;
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#29211a';
            ctx.fillRect(0, 0, size, size);

            const rand = this.seededRandom(77);
            for (let i = 0; i < 600; i++) {
                const v = 26 + Math.floor(rand() * 34);
                ctx.fillStyle = `rgb(${v + 8}, ${v + 2}, ${v - 4})`;
                ctx.fillRect(rand() * size, rand() * size, 3, 3);
            }

            ctx.strokeStyle = 'rgba(218, 165, 32, 0.38)';
            ctx.lineWidth = 1.6;
            for (let c = 0; c < 18; c++) {
                ctx.beginPath();
                let cx = rand() * size;
                let cy = rand() * size;
                ctx.moveTo(cx, cy);
                for (let s = 0; s < 4; s++) {
                    cx += (rand() - 0.5) * 45;
                    cy += (rand() - 0.5) * 45;
                    ctx.lineTo(cx, cy);
                }
                ctx.stroke();
            }

            const map = this.applyColorEncoding(new THREE.CanvasTexture(canvas));
            map.wrapS = map.wrapT = THREE.RepeatWrapping;
            map.repeat.set(6, 18);

            return new THREE.MeshPhysicalMaterial({
                map,
                roughness: 0.18,
                metalness: 0.1,
                clearcoat: 0.95,
                clearcoatRoughness: 0.05
            });
        }

        createArcaneRuneMaterial() {
            const size = 256;
            const canvas = document.createElement('canvas');
            canvas.width = canvas.height = size;
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#083344';
            ctx.fillRect(0, 0, size, size);

            ctx.strokeStyle = '#67e8f9';
            ctx.lineWidth = 4;
            ctx.strokeRect(16, 16, size - 32, size - 32);
            ctx.beginPath();
            ctx.arc(size / 2, size / 2, 74, 0, Math.PI * 2);
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(size / 2, 34);
            ctx.lineTo(size - 34, size / 2);
            ctx.lineTo(size / 2, size - 34);
            ctx.lineTo(34, size / 2);
            ctx.closePath();
            ctx.stroke();

            const map = this.applyColorEncoding(new THREE.CanvasTexture(canvas));

            return new THREE.MeshStandardMaterial({
                map,
                emissiveMap: map,
                emissive: new THREE.Color('#22d3ee'),
                emissiveIntensity: 1.85,
                roughness: 0.25,
                metalness: 0.4
            });
        }

        createCanyonRoadMaterial() {
            const size = 512;
            const diffCanvas = document.createElement('canvas');
            const bumpCanvas = document.createElement('canvas');
            diffCanvas.width = bumpCanvas.width = size;
            diffCanvas.height = bumpCanvas.height = size;
            const dCtx = diffCanvas.getContext('2d');
            const bCtx = bumpCanvas.getContext('2d');

            this.paintStoneBase(dCtx, bCtx, size, 1777, [92, 78, 64]);

            dCtx.strokeStyle = 'rgba(28, 22, 18, 0.36)';
            bCtx.strokeStyle = 'rgba(70, 70, 70, 0.5)';
            dCtx.lineWidth = 6;
            bCtx.lineWidth = 8;
            [155, 357].forEach((tx) => {
                dCtx.beginPath();
                bCtx.beginPath();
                dCtx.moveTo(tx, 0);
                dCtx.lineTo(tx, size);
                bCtx.moveTo(tx, 0);
                bCtx.lineTo(tx, size);
                dCtx.stroke();
                bCtx.stroke();
            });

            const map = this.applyColorEncoding(new THREE.CanvasTexture(diffCanvas));
            const bumpMap = new THREE.CanvasTexture(bumpCanvas);
            [map, bumpMap].forEach(t => {
                t.wrapS = t.wrapT = THREE.RepeatWrapping;
                t.repeat.set(6, 2);
                t.anisotropy = 4;
            });

            return new THREE.MeshStandardMaterial({
                map,
                bumpMap,
                bumpScale: 0.09,
                roughness: 0.84,
                metalness: 0.08
            });
        }

        createMythologyReliefMaterial(themeIdx) {
            const size = 512;
            const diffCanvas = document.createElement('canvas');
            const bumpCanvas = document.createElement('canvas');
            const emCanvas = document.createElement('canvas');
            diffCanvas.width = bumpCanvas.width = emCanvas.width = size;
            diffCanvas.height = bumpCanvas.height = emCanvas.height = size;

            const dCtx = diffCanvas.getContext('2d');
            const bCtx = bumpCanvas.getContext('2d');
            const eCtx = emCanvas.getContext('2d');

            this.paintStoneBase(dCtx, bCtx, size, 2400 + themeIdx * 91, [118, 88, 60]);
            this.drawGreekMeanderBorder(dCtx, bCtx, size);
            eCtx.fillStyle = '#000000';
            eCtx.fillRect(0, 0, size, size);

            const drawPictographs = (xCol) => {
                for (let y = 64; y < size - 64; y += 36) {
                    dCtx.strokeStyle = 'rgba(28, 18, 10, 0.78)';
                    bCtx.strokeStyle = '#303030';
                    dCtx.lineWidth = 2.5;
                    bCtx.lineWidth = 3.5;
                    dCtx.beginPath();
                    bCtx.beginPath();
                    if ((y + themeIdx) % 3 === 0) {
                        dCtx.ellipse(xCol, y, 11, 6, 0, 0, Math.PI * 2);
                        bCtx.ellipse(xCol, y, 11, 6, 0, 0, Math.PI * 2);
                    } else if ((y + themeIdx) % 3 === 1) {
                        dCtx.arc(xCol, y, 8, 0, Math.PI);
                        dCtx.moveTo(xCol - 10, y + 12);
                        dCtx.lineTo(xCol + 10, y + 12);
                        bCtx.arc(xCol, y, 8, 0, Math.PI);
                    } else {
                        dCtx.moveTo(xCol, y - 9);
                        dCtx.lineTo(xCol + 9, y);
                        dCtx.lineTo(xCol, y + 9);
                        dCtx.lineTo(xCol - 9, y);
                        dCtx.closePath();
                        bCtx.moveTo(xCol, y - 9);
                        bCtx.lineTo(xCol + 9, y);
                        bCtx.lineTo(xCol, y + 9);
                        bCtx.lineTo(xCol - 9, y);
                        bCtx.closePath();
                    }
                    dCtx.stroke();
                    bCtx.stroke();
                }
            };
            drawPictographs(58);
            drawPictographs(size - 58);

            const cx = size / 2;
            const cy = size / 2;
            const goldInlay = 'rgba(232, 182, 68, 0.78)';
            const darkCarve = 'rgba(22, 15, 10, 0.85)';

            const strokeCarvedGold = (drawFn, width = 5, glow = false) => {
                bCtx.save();
                bCtx.strokeStyle = '#242424';
                bCtx.lineWidth = width + 4;
                drawFn(bCtx);
                bCtx.stroke();
                bCtx.restore();

                dCtx.save();
                dCtx.strokeStyle = darkCarve;
                dCtx.lineWidth = width + 3;
                drawFn(dCtx);
                dCtx.stroke();
                dCtx.strokeStyle = goldInlay;
                dCtx.lineWidth = width;
                drawFn(dCtx);
                dCtx.stroke();
                dCtx.restore();

                if (glow) {
                    eCtx.save();
                    eCtx.strokeStyle = 'rgba(217, 160, 54, 0.45)';
                    eCtx.lineWidth = Math.max(2, width - 1);
                    drawFn(eCtx);
                    eCtx.stroke();
                    eCtx.restore();
                }
            };

            if (themeIdx === 0) {
                strokeCarvedGold((ctx) => {
                    ctx.beginPath();
                    ctx.moveTo(cx - 90, cy + 120);
                    ctx.bezierCurveTo(cx - 140, cy + 20, cx + 130, cy - 10, cx, cy - 125);
                    ctx.moveTo(cx - 18, cy - 42);
                    ctx.lineTo(cx - 145, cy - 95);
                    ctx.lineTo(cx - 110, cy + 5);
                    ctx.moveTo(cx + 18, cy - 42);
                    ctx.lineTo(cx + 145, cy - 95);
                    ctx.lineTo(cx + 110, cy + 5);
                }, 6, true);
            } else if (themeIdx === 1) {
                strokeCarvedGold((ctx) => {
                    ctx.beginPath();
                    ctx.arc(cx, cy - 15, 92, 0.35, Math.PI * 1.85);
                    ctx.moveTo(cx - 35, cy - 85);
                    ctx.lineTo(cx + 22, cy - 12);
                    ctx.lineTo(cx + 95, cy - 45);
                    ctx.moveTo(cx + 48, cy - 95);
                    ctx.lineTo(cx + 88, cy - 125);
                    ctx.lineTo(cx + 115, cy - 75);
                    ctx.closePath();
                }, 6, true);
            } else if (themeIdx === 2) {
                strokeCarvedGold((ctx) => {
                    ctx.beginPath();
                    ctx.moveTo(cx - 120, cy + 95);
                    ctx.lineTo(cx, cy - 95);
                    ctx.lineTo(cx + 120, cy + 95);
                    ctx.closePath();
                    [-95, -62, 62, 95].forEach(ox => {
                        ctx.moveTo(cx + ox, cy + 95);
                        ctx.lineTo(cx + ox, cy + 48);
                        ctx.arc(cx + ox, cy + 36, 8, 0, Math.PI * 2);
                    });
                }, 5, false);
            } else if (themeIdx === 3) {
                strokeCarvedGold((ctx) => {
                    ctx.beginPath();
                    ctx.moveTo(95, cy);
                    ctx.lineTo(size - 95, cy);
                    ctx.arc(cx, cy - 72, 46, 0, Math.PI * 2);
                    ctx.arc(cx, cy + 72, 46, 0, Math.PI * 2);
                    ctx.moveTo(cx - 65, cy - 15);
                    ctx.lineTo(cx, cy - 128);
                    ctx.lineTo(cx + 65, cy - 15);
                    ctx.moveTo(cx - 65, cy + 15);
                    ctx.lineTo(cx, cy + 128);
                    ctx.lineTo(cx + 65, cy + 15);
                }, 5, true);
            } else if (themeIdx === 4) {
                strokeCarvedGold((ctx) => {
                    ctx.beginPath();
                    ctx.strokeRect(cx - 105, cy - 115, 210, 230);
                    ctx.moveTo(cx - 105, cy - 115);
                    ctx.lineTo(cx + 105, cy + 115);
                    ctx.moveTo(cx + 105, cy - 115);
                    ctx.lineTo(cx - 105, cy + 115);
                    ctx.arc(cx, cy, 54, 0, Math.PI * 2);
                }, 5, true);
            } else {
                strokeCarvedGold((ctx) => {
                    ctx.beginPath();
                    ctx.arc(cx, cy, 74, 0, Math.PI * 2);
                    for (let r = 0; r < 12; r++) {
                        const ang = (r / 12) * Math.PI * 2;
                        ctx.moveTo(cx + Math.cos(ang) * 86, cy + Math.sin(ang) * 86);
                        ctx.lineTo(cx + Math.cos(ang) * 126, cy + Math.sin(ang) * 126);
                    }
                }, 5, true);
            }

            const map = this.applyColorEncoding(new THREE.CanvasTexture(diffCanvas));
            const bumpMap = new THREE.CanvasTexture(bumpCanvas);
            const emMap = this.applyColorEncoding(new THREE.CanvasTexture(emCanvas));

            return new THREE.MeshStandardMaterial({
                map,
                bumpMap,
                bumpScale: 0.11,
                emissiveMap: emMap,
                emissive: new THREE.Color('#ffbe44'),
                emissiveIntensity: 0.45,
                roughness: 0.68,
                metalness: 0.22
            });
        }

        createDragonCelestialSealMaterial() {
            const size = 1024;
            const diffCanvas = document.createElement('canvas');
            const chanCanvas = document.createElement('canvas');
            diffCanvas.width = chanCanvas.width = size;
            diffCanvas.height = chanCanvas.height = size;

            const dCtx = diffCanvas.getContext('2d');
            const cCtx = chanCanvas.getContext('2d');
            const cx = size / 2;
            const cy = size / 2;

            dCtx.fillStyle = '#191512';
            dCtx.fillRect(0, 0, size, size);
            cCtx.fillStyle = '#000000';
            cCtx.fillRect(0, 0, size, size);

            const rand = this.seededRandom(7777);
            for (let i = 0; i < 900; i++) {
                const x = rand() * size;
                const y = rand() * size;
                const rad = 3 + rand() * 20;
                const v = 22 + Math.floor(rand() * 24);
                dCtx.fillStyle = `rgba(${v + 6}, ${v + 3}, ${v}, 0.18)`;
                dCtx.beginPath();
                dCtx.arc(x, y, rad, 0, Math.PI * 2);
                dCtx.fill();
            }

            const rings = [
                { r: 492, w: 14, col: '#d9a036', chan: 0.7 },
                { r: 468, w: 5,  col: '#cbd5e1', chan: 0.9 },
                { r: 405, w: 10, col: '#d9a036', chan: 0.8 },
                { r: 382, w: 4,  col: '#cbd5e1', chan: 1.0 },
                { r: 295, w: 12, col: '#e6b84c', chan: 0.85 },
                { r: 215, w: 6,  col: '#cbd5e1', chan: 1.0 },
                { r: 128, w: 8,  col: '#d9a036', chan: 0.95 }
            ];

            rings.forEach(({ r, w, col, chan }) => {
                dCtx.strokeStyle = col;
                dCtx.lineWidth = w;
                dCtx.beginPath();
                dCtx.arc(cx, cy, r, 0, Math.PI * 2);
                dCtx.stroke();

                cCtx.strokeStyle = `rgb(${Math.floor(chan * 255)}, 80, 0)`;
                cCtx.lineWidth = Math.max(4, w - 2);
                cCtx.beginPath();
                cCtx.arc(cx, cy, r, 0, Math.PI * 2);
                cCtx.stroke();
            });

            for (let s = 0; s < 12; s++) {
                const a1 = (s / 12) * Math.PI * 2;
                const a2 = ((s + 5) / 12) * Math.PI * 2;
                dCtx.strokeStyle = s % 2 === 0 ? 'rgba(217, 160, 54, 0.65)' : 'rgba(203, 213, 225, 0.55)';
                dCtx.lineWidth = 3.5;
                dCtx.beginPath();
                dCtx.moveTo(cx + Math.cos(a1) * 295, cy + Math.sin(a1) * 295);
                dCtx.lineTo(cx + Math.cos(a2) * 295, cy + Math.sin(a2) * 295);
                dCtx.stroke();

                cCtx.strokeStyle = 'rgb(220, 120, 0)';
                cCtx.lineWidth = 3.5;
                cCtx.beginPath();
                cCtx.moveTo(cx + Math.cos(a1) * 295, cy + Math.sin(a1) * 295);
                cCtx.lineTo(cx + Math.cos(a2) * 295, cy + Math.sin(a2) * 295);
                cCtx.stroke();

                const zx = cx + Math.cos(a1) * 436;
                const zy = cy + Math.sin(a1) * 436;

                dCtx.save();
                dCtx.translate(zx, zy);
                dCtx.rotate(a1 + Math.PI / 2);
                dCtx.strokeStyle = '#f5cf70';
                dCtx.lineWidth = 4;
                dCtx.beginPath();
                dCtx.arc(0, 0, 22, 0.25, Math.PI * 1.75);
                dCtx.moveTo(-10, -6);
                dCtx.lineTo(10, -6);
                dCtx.moveTo(0, -16);
                dCtx.lineTo(0, 10);
                dCtx.stroke();
                dCtx.restore();

                cCtx.save();
                cCtx.translate(zx, zy);
                cCtx.fillStyle = 'rgb(255, 190, 0)';
                cCtx.beginPath();
                cCtx.arc(0, 0, 16, 0, Math.PI * 2);
                cCtx.fill();
                cCtx.restore();
            }

            for (let r = 0; r < 48; r++) {
                const ang = (r / 48) * Math.PI * 2;
                const rIn = 328;
                const rOut = r % 2 === 0 ? 356 : 346;
                dCtx.strokeStyle = 'rgba(226, 232, 240, 0.72)';
                dCtx.lineWidth = 3;
                dCtx.beginPath();
                dCtx.moveTo(cx + Math.cos(ang) * rIn, cy + Math.sin(ang) * rIn);
                dCtx.lineTo(cx + Math.cos(ang) * rOut, cy + Math.sin(ang) * rOut);
                dCtx.stroke();
            }

            const drawCenterDragonAndMoon = (ctx, fillStyle, strokeStyle, lw) => {
                ctx.save();
                ctx.fillStyle = fillStyle;
                ctx.strokeStyle = strokeStyle;
                ctx.lineWidth = lw;

                ctx.beginPath();
                ctx.arc(cx, cy + 10, 68, 0.2, Math.PI * 1.82);
                ctx.stroke();

                ctx.beginPath();
                ctx.moveTo(cx + 28, cy - 42);
                ctx.lineTo(cx + 68, cy - 68);
                ctx.lineTo(cx + 76, cy - 18);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();

                ctx.beginPath();
                ctx.moveTo(cx, cy - 108);
                ctx.lineTo(cx + 42, cy - 22);
                ctx.lineTo(cx, cy + 48);
                ctx.lineTo(cx - 42, cy - 22);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();

                [-1, 1].forEach(dir => {
                    ctx.beginPath();
                    ctx.moveTo(dir * 38 + cx, cy - 15);
                    ctx.lineTo(dir * 135 + cx, cy - 68);
                    ctx.lineTo(dir * 205 + cx, cy - 34);
                    ctx.lineTo(dir * 145 + cx, cy + 4);
                    ctx.lineTo(dir * 182 + cx, cy + 36);
                    ctx.lineTo(dir * 86 + cx, cy + 16);
                    ctx.lineTo(dir * 26 + cx, cy + 38);
                    ctx.closePath();
                    ctx.fill();
                    ctx.stroke();
                });

                ctx.beginPath();
                ctx.moveTo(cx, cy + 48);
                ctx.lineTo(cx, cy + 112);
                ctx.stroke();
                ctx.restore();
            };

            drawCenterDragonAndMoon(dCtx, 'rgba(218, 165, 58, 0.86)', '#f7d574', 4);
            drawCenterDragonAndMoon(cCtx, 'rgb(255, 255, 0)', 'rgb(255, 255, 0)', 6);

            const diffMap = this.applyColorEncoding(new THREE.CanvasTexture(diffCanvas));
            const chanMap = new THREE.CanvasTexture(chanCanvas);
            diffMap.anisotropy = this.anisotropy;
            chanMap.anisotropy = this.anisotropy;

            this.sealUniforms = {
                uDiffMap: { value: diffMap },
                uChanMap: { value: chanMap },
                uTime: { value: 0 },
                uGlowColor: { value: new THREE.Color('#f59e0b') },
                uSecondaryColor: { value: new THREE.Color('#38bdf8') },
                uIntensity: { value: 0.35 },
                uPulseSpeed: { value: 1.2 }
            };

            // The page's seal shader (rings flowing out from the centre, the dragon emblem breathing) as standard parts:
            // the painted disc as the colour, its channel map as the glow, pulsed and tinted per frame (updateSeal).
            const sealMaterial = new THREE.MeshStandardMaterial({
                map: diffMap,
                emissiveMap: chanMap,
                emissive: new THREE.Color('#f59e0b'),
                emissiveIntensity: 0.35,
                roughness: 0.5,
                metalness: 0.2
            });
            this.sealMaterial = sealMaterial;
            return sealMaterial;
        }

        updateSeal(time) {
            const u = this.sealUniforms, m = this.sealMaterial;
            if (!u || !m) return;
            u.uTime.value = time;
            const wave = 0.5 + 0.5 * Math.sin(time * u.uPulseSpeed.value);
            const breath = 0.65 + 0.35 * Math.sin(time * u.uPulseSpeed.value * 0.8);
            m.emissive.copy(u.uGlowColor.value).lerp(u.uSecondaryColor.value, 0.35 * breath);
            m.emissiveIntensity = u.uIntensity.value * (0.55 + 0.45 * wave) * 1.6;
        }
    }

    class GoldenDragonSanctumBuilder {
        constructor(root) {
            this.artFactory = new ProceduralArtFactory();
            this.scene = root; // the page builds into its scene; here, into the raid's own root
            this.spawnPoint = new THREE.Vector3(2.4, 3.64, -34.5);
            this.checkpointPos = new THREE.Vector3(0.0, 0.0, 111.0);
            this.player = { pos: this.spawnPoint.clone() }; // the game's hero, copied in each frame
            this.secretDoorState = 'Closed';
            this.secretDoorZ = -0.85;
            this.secretDoorClosedZ = -0.85;
            this.secretDoorOpenZ = -3.72;
            this.sealState = 'dormant';
            this.bossEncounterActive = false;
            this.bossDefeated = false;
            this.spawnsVisible = true;
            this.torchLights = [];
            this.magicObjects = [];
            this.fastenerMatrices = [];
            this.activeInteraction = null;
            this.toasts = [];
            this.floorZones = [];
            this.wallBoxes = [];

            this.initMaterials();
            this.assembleCompleteDungeon();
            this.buildInstancedDiamondFasteners();
            this.initLighting();
            this.buildCollisionGeometry();
            this.setSealState('dormant', true);
        }

        initMaterials() {
            this.tileMaterials = [
                this.artFactory.createTileMaterial(0),
                this.artFactory.createTileMaterial(1),
                this.artFactory.createTileMaterial(2),
                this.artFactory.createTileMaterial(3)
            ];
            this.instancedTileMaterial = this.artFactory.createInstancedSanctumTileMaterial();
            this.brickMaterials = [
                this.artFactory.createCleanBrickMaterial(0),
                this.artFactory.createCleanBrickMaterial(1),
                this.artFactory.createCleanBrickMaterial(2),
                this.artFactory.createCleanBrickMaterial(3)
            ];
            this.goldMaterial = this.artFactory.createGoldTrimMaterial();
            this.silverMaterial = this.artFactory.createSilverTrimMaterial();
            this.mortarMaterial = this.artFactory.createMortarMaterial();
            this.resinCoatMaterial = this.artFactory.createResinCoatMaterial();
            this.arcaneMaterial = this.artFactory.createArcaneRuneMaterial();
            this.canyonRoadMaterial = this.artFactory.createCanyonRoadMaterial();

            this.mythologyMaterials = [0, 1, 2, 3, 4, 5].map(i =>
                this.artFactory.createMythologyReliefMaterial(i)
            );

            this.dragonSealMaterial = this.artFactory.createDragonCelestialSealMaterial();

            this.obsidianMaterial = new THREE.MeshStandardMaterial({
                color: '#1b1714',
                roughness: 0.42,
                metalness: 0.35
            });
            this.crystalCyanMat = new THREE.MeshStandardMaterial({
                color: '#67e8f9',
                emissive: '#0891b2',
                emissiveIntensity: 1.5,
                roughness: 0.18,
                metalness: 0.25
            });
            this.crystalAmberMat = new THREE.MeshStandardMaterial({
                color: '#fcd34d',
                emissive: '#d97706',
                emissiveIntensity: 1.35,
                roughness: 0.2,
                metalness: 0.25
            });
            this.waterPoolMat = new THREE.MeshStandardMaterial({
                color: '#0c4a6e',
                emissive: '#075985',
                emissiveIntensity: 0.65,
                roughness: 0.08,
                metalness: 0.85,
                transparent: true,
                opacity: 0.86
            });
        }

        queueDiamondFastener(x, y, z, rotX = 0, rotY = 0, rotZ = 0, scale = 1.0) {
            const dummy = new THREE.Object3D();
            dummy.position.set(x, y, z);
            dummy.rotation.set(rotX, rotY, rotZ);
            dummy.scale.setScalar(scale);
            dummy.updateMatrix();
            this.fastenerMatrices.push(dummy.matrix.clone());
        }

        buildInstancedDiamondFasteners() {
            const count = this.fastenerMatrices.length;
            if (count === 0) return;

            const shape = new THREE.Shape();
            shape.moveTo(0, 0.22);
            shape.lineTo(0.14, 0);
            shape.lineTo(0, -0.22);
            shape.lineTo(-0.14, 0);
            shape.closePath();

            const diamondGeo = new THREE.ExtrudeGeometry(shape, {
                depth: 0.035,
                bevelEnabled: true,
                bevelThickness: 0.018,
                bevelSize: 0.016,
                bevelSegments: 2
            });

            const instMesh = new THREE.InstancedMesh(diamondGeo, this.goldMaterial, count);
            instMesh.castShadow = false;
            instMesh.receiveShadow = true;

            const rand = this.artFactory.seededRandom(9191);
            const color = new THREE.Color();

            for (let i = 0; i < count; i++) {
                instMesh.setMatrixAt(i, this.fastenerMatrices[i]);
                const shade = 0.84 + rand() * 0.26;
                color.setRGB(shade, shade * (0.94 + rand() * 0.06), shade * (0.82 + rand() * 0.12));
                if (instMesh.setColorAt) instMesh.setColorAt(i, color);
            }
            instMesh.instanceMatrix.needsUpdate = true;
            if (instMesh.instanceColor) instMesh.instanceColor.needsUpdate = true;
            this.scene.add(instMesh);
        }

        buildArchitecturalCeiling(targetGroup, {
            minX, maxX, minZ, maxZ, heightY, beamSpacing = 3.2, beamAlongX = true
        }) {
            const width = maxX - minX;
            const depth = maxZ - minZ;
            const cx = (minX + maxX) / 2;
            const cz = (minZ + maxZ) / 2;

            const roofSlab = new THREE.Mesh(
                new THREE.BoxGeometry(width + 0.6, 0.42, depth + 0.6),
                this.brickMaterials[1]
            );
            roofSlab.position.set(cx, heightY + 0.21, cz);
            roofSlab.receiveShadow = true;
            targetGroup.add(roofSlab);

            if (beamAlongX) {
                for (let z = minZ + beamSpacing * 0.5; z <= maxZ - beamSpacing * 0.3; z += beamSpacing) {
                    const beam = new THREE.Mesh(new THREE.BoxGeometry(width + 0.1, 0.24, 0.32), this.goldMaterial);
                    beam.position.set(cx, heightY - 0.1, z);
                    targetGroup.add(beam);

                    const silverStrip = new THREE.Mesh(new THREE.BoxGeometry(width + 0.12, 0.06, 0.12), this.silverMaterial);
                    silverStrip.position.set(cx, heightY - 0.23, z);
                    targetGroup.add(silverStrip);

                    this.queueDiamondFastener(minX + 0.28, heightY - 0.12, z, 0, Math.PI / 2, 0, 0.85);
                    this.queueDiamondFastener(maxX - 0.28, heightY - 0.12, z, 0, -Math.PI / 2, 0, 0.85);
                }
            } else {
                for (let x = minX + beamSpacing * 0.5; x <= maxX - beamSpacing * 0.3; x += beamSpacing) {
                    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, depth + 0.1), this.goldMaterial);
                    beam.position.set(x, heightY - 0.1, cz);
                    targetGroup.add(beam);

                    const silverStrip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, depth + 0.12), this.silverMaterial);
                    silverStrip.position.set(x, heightY - 0.23, cz);
                    targetGroup.add(silverStrip);

                    this.queueDiamondFastener(x, heightY - 0.12, minZ + 0.28, 0, 0, 0, 0.85);
                    this.queueDiamondFastener(x, heightY - 0.12, maxZ - 0.28, 0, Math.PI, 0, 0.85);
                }
            }
        }

        assembleCompleteDungeon() {
            this.dungeonRoot = new THREE.Group();
            this.dungeonRoot.name = 'Fallen_Sky_Complete_Dungeon';
            this.scene.add(this.dungeonRoot);

            this.buildNaturalCaveEntrance(this.dungeonRoot);
            this.hallwayAttachedModule = this.createHallwayAttachedModule();
            this.dungeonRoot.add(this.hallwayAttachedModule);
            this.buildConnectedTJunctionAssembly(this.dungeonRoot);
            this.buildFirstCeremonialChamber(this.dungeonRoot);
            this.buildConnectedHallwayB(this.dungeonRoot);
            this.buildBossPreparationArea(this.dungeonRoot);
            this.buildGoldenDragonSanctum(this.dungeonRoot);
        }

        buildNaturalCaveEntrance(parentGroup) {
            const caveGroup = new THREE.Group();
            caveGroup.name = 'Zone1_Natural_Cave_Entrance';
            parentGroup.add(caveGroup);

            const baseY = 3.64;
            const startZ = -38.5;
            const endZ = -24.5;
            const lenZ = endZ - startZ;
            const midZ = (startZ + endZ) / 2;
            const centerX = 2.4;
            const halfW = 1.65;
            const ceilY = baseY + 4.36;

            const caveFloor = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2 + 0.6, 0.5, lenZ + 0.6), this.mortarMaterial);
            caveFloor.position.set(centerX, baseY - 0.25, midZ);
            caveFloor.receiveShadow = true;
            caveGroup.add(caveFloor);

            const caveResin = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2, 0.06, lenZ), this.resinCoatMaterial);
            caveResin.position.set(centerX, baseY + 0.03, midZ);
            caveGroup.add(caveResin);

            for (let i = 0; i < 10; i++) {
                const tz = startZ + 1.1 + i * 1.32;
                const slab = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.08, 1.12), this.tileMaterials[i % this.tileMaterials.length]);
                slab.position.set(centerX, baseY + 0.04, tz);
                slab.rotation.y = Math.PI / 4;
                slab.receiveShadow = true;
                caveGroup.add(slab);

                const collar = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.06, 1.18), i % 2 === 0 ? this.goldMaterial : this.silverMaterial);
                collar.position.set(centerX, baseY + 0.032, tz);
                collar.rotation.y = Math.PI / 4;
                caveGroup.add(collar);
            }

            [-1, 1].forEach((side) => {
                const curb = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, lenZ), this.goldMaterial);
                curb.position.set(centerX + side * (halfW - 0.12), baseY + 0.08, midZ);
                caveGroup.add(curb);
            });

            const wallSegmentGroup = new THREE.Group();
            wallSegmentGroup.position.set(0, baseY, 0);
            caveGroup.add(wallSegmentGroup);

            [-1, 1].forEach((side, idx) => {
                this.populateArchitecturalBrickWall(wallSegmentGroup, {
                    axis: 'z',
                    fixedCoord: centerX + side * halfW,
                    normalDir: -side,
                    spanMin: startZ,
                    spanMax: endZ,
                    wallHeight: 4.36,
                    rows: 10,
                    openings: [],
                    includeCrown: true,
                    seed: 1105 + idx * 23
                });
            });

            this.populateArchitecturalBrickWall(wallSegmentGroup, {
                axis: 'x',
                fixedCoord: startZ,
                normalDir: 1,
                spanMin: centerX - halfW,
                spanMax: centerX + halfW,
                wallHeight: 4.36,
                rows: 10,
                openings: [],
                includeCrown: true,
                seed: 1155
            });

            this.buildArchitecturalCeiling(caveGroup, {
                minX: centerX - halfW - 0.15,
                maxX: centerX + halfW + 0.15,
                minZ: startZ,
                maxZ: endZ,
                heightY: ceilY,
                beamSpacing: 2.8,
                beamAlongX: true
            });

            [-35.0, -30.5, -26.0].forEach((lz, idx) => {
                const torchLight = new THREE.PointLight('#ffae42', 3.8, 12.0, 1.45);
                torchLight.position.set(centerX, baseY + 2.6, lz);
                caveGroup.add(torchLight);
                this.torchLights.push({ light: torchLight, baseIntensity: 3.8, phase: idx * 1.4 });
            });
        }

        populateStraightPathwaySegment(targetGroup, config = {}) {
            const {
                pathLength = 24.0,
                pathWidth = 3.8,
                rightCurbSegments = [[-12.0, 12.0]],
                leftCurbSegments = [[-12.0, 12.0]],
                includeSecretThreshold = false,
                seed = 42
            } = config;

            const rand = this.artFactory.seededRandom(seed);

            const bed = new THREE.Mesh(new THREE.BoxGeometry(pathWidth + 0.8, 0.24, pathLength), this.mortarMaterial);
            bed.position.set(0, -0.12, 0);
            bed.receiveShadow = true;
            targetGroup.add(bed);

            const resinFlood = new THREE.Mesh(new THREE.BoxGeometry(pathWidth + 0.06, 0.095, pathLength - 0.08), this.resinCoatMaterial);
            resinFlood.position.set(0, 0.072, 0);
            resinFlood.receiveShadow = true;
            targetGroup.add(resinFlood);

            const diag = 1.22;
            const tileSide = diag / Math.SQRT2;
            const fullGeo = new THREE.BoxGeometry(tileSide, 0.12, tileSide);
            const rimGeo = new THREE.BoxGeometry(tileSide + 0.03, 0.09, tileSide + 0.03);

            const halfShape = new THREE.Shape();
            halfShape.moveTo(0, 0);
            halfShape.lineTo(tileSide, 0);
            halfShape.lineTo(0, tileSide);
            halfShape.closePath();
            const halfGeo = new THREE.ExtrudeGeometry(halfShape, {
                depth: 0.12,
                bevelEnabled: true,
                bevelThickness: 0.01,
                bevelSize: 0.01,
                bevelSegments: 2
            });
            halfGeo.rotateX(Math.PI / 2);

            const numRows = Math.floor(pathLength / diag);
            const startZ = -((numRows - 1) * diag) / 2;

            for (let r = 0; r < numRows; r++) {
                const z = startZ + r * diag;
                const isEven = r % 2 === 0;
                const xOffsets = isEven ? [-diag, 0, diag] : [-diag * 0.5, diag * 0.5];

                xOffsets.forEach((x, idx) => {
                    const mat = this.tileMaterials[(r * 3 + idx) % this.tileMaterials.length];
                    const tile = new THREE.Mesh(fullGeo, mat);
                    tile.position.set(x, 0.06 + (rand() - 0.5) * 0.004, z);
                    tile.rotation.y = Math.PI / 4;
                    tile.castShadow = true;
                    tile.receiveShadow = true;
                    targetGroup.add(tile);

                    const collar = new THREE.Mesh(rimGeo, (r + idx) % 3 === 0 ? this.silverMaterial : this.goldMaterial);
                    collar.position.set(x, 0.052, z);
                    collar.rotation.y = Math.PI / 4;
                    targetGroup.add(collar);
                });

                if (!isEven) {
                    [-1, 1].forEach((side, sIdx) => {
                        const mat = this.tileMaterials[(r + sIdx + 1) % this.tileMaterials.length];
                        const halfTile = new THREE.Mesh(halfGeo, mat);
                        halfTile.position.set(side * (diag * 1.48), 0.12, z);
                        halfTile.rotation.y = side === -1 ? -Math.PI / 4 : (3 * Math.PI) / 4;
                        halfTile.castShadow = true;
                        halfTile.receiveShadow = true;
                        targetGroup.add(halfTile);
                    });
                }
            }

            const curbXRight = pathWidth / 2 + 0.18;
            const curbXLeft = -(pathWidth / 2 + 0.18);

            rightCurbSegments.forEach(([z0, z1]) => {
                const segLen = z1 - z0;
                const segMid = (z0 + z1) / 2;
                const curb = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.19, segLen), this.goldMaterial);
                curb.position.set(curbXRight, 0.095, segMid);
                curb.castShadow = true;
                curb.receiveShadow = true;
                targetGroup.add(curb);

                const innerBead = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.23, segLen), this.silverMaterial);
                innerBead.position.set(curbXRight - 0.19, 0.115, segMid);
                targetGroup.add(innerBead);
            });

            if (includeSecretThreshold) {
                const secretThreshold = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.04, 2.8), this.goldMaterial);
                secretThreshold.position.set(curbXRight + 0.1, 0.02, -0.85);
                targetGroup.add(secretThreshold);
            }

            leftCurbSegments.forEach(([z0, z1]) => {
                const segLen = z1 - z0;
                const segMid = (z0 + z1) / 2;
                const curb = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.19, segLen), this.goldMaterial);
                curb.position.set(curbXLeft, 0.095, segMid);
                curb.castShadow = true;
                curb.receiveShadow = true;
                targetGroup.add(curb);

                const innerBead = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.23, segLen), this.silverMaterial);
                innerBead.position.set(curbXLeft + 0.19, 0.115, segMid);
                targetGroup.add(innerBead);
            });
        }

        getHallwaySeamY(s, rowIdx, rows = 9, wallHeight = 3.9, baseOffset = 0.16) {
            const rowH = (wallHeight - 0.45) / rows;
            if (rowIdx <= 0) return baseOffset;
            if (rowIdx >= rows) return wallHeight - 0.32;
            const base = baseOffset + rowIdx * rowH;
            const phase = s * 0.55 + rowIdx * 1.15;
            const cycle = ((phase % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);

            let offset;
            if (cycle < 1.6) {
                offset = (cycle / 1.6) * 0.13;
            } else if (cycle < 3.1) {
                offset = 0.13;
            } else if (cycle < 4.5) {
                offset = 0.13 * (1 - (cycle - 3.1) / 1.4);
            } else {
                offset = Math.sin((cycle - 4.5) * 3.5) * 0.09;
            }
            return base + offset;
        }

        createSpanBrickGeometry(s0, s1, rowIdx, depth, rows = 9, wallHeight = 3.9, yBotClamp = null, yTopClamp = null) {
            const steps = 10;
            const shape = new THREE.Shape();
            const calcBot = (s) => {
                const y = this.getHallwaySeamY(s, rowIdx, rows, wallHeight) + 0.014;
                return yBotClamp !== null ? Math.max(y, yBotClamp) : y;
            };
            const calcTop = (s) => {
                const y = this.getHallwaySeamY(s, rowIdx + 1, rows, wallHeight) - 0.014;
                return yTopClamp !== null ? Math.min(y, yTopClamp) : y;
            };

            shape.moveTo(s0, calcBot(s0));
            for (let i = 1; i <= steps; i++) {
                const s = s0 + ((s1 - s0) * i) / steps;
                shape.lineTo(s, calcBot(s));
            }
            for (let i = steps; i >= 0; i--) {
                const s = s0 + ((s1 - s0) * i) / steps;
                shape.lineTo(s, calcTop(s));
            }
            shape.closePath();

            return new THREE.ExtrudeGeometry(shape, {
                depth,
                bevelEnabled: true,
                bevelThickness: 0.012,
                bevelSize: 0.012,
                bevelSegments: 1 // game: one bevel step (the page uses 2)
            });
        }

        createSpanSeamGeometry(sStart, sEnd, rowIdx, halfThick, depth, rows = 9, wallHeight = 3.9) {
            const steps = Math.max(10, Math.floor(Math.abs(sEnd - sStart) * 4));
            const shape = new THREE.Shape();
            shape.moveTo(sStart, this.getHallwaySeamY(sStart, rowIdx, rows, wallHeight) - halfThick);
            for (let i = 1; i <= steps; i++) {
                const s = sStart + ((sEnd - sStart) * i) / steps;
                shape.lineTo(s, this.getHallwaySeamY(s, rowIdx, rows, wallHeight) - halfThick);
            }
            for (let i = steps; i >= 0; i--) {
                const s = sStart + ((sEnd - sStart) * i) / steps;
                shape.lineTo(s, this.getHallwaySeamY(s, rowIdx, rows, wallHeight) + halfThick);
            }
            shape.closePath();

            return new THREE.ExtrudeGeometry(shape, {
                depth,
                bevelEnabled: false
            });
        }

        populateArchitecturalBrickWall(targetGroup, config) {
            const {
                axis = 'z',
                fixedCoord = 0,
                normalDir = 1,
                spanMin = -12,
                spanMax = 12,
                wallHeight = 3.9,
                rows = 9,
                openings = [],
                includeCrown = true,
                seed = 909
            } = config;

            const rand = this.artFactory.seededRandom(seed);
            const totalSpan = spanMax - spanMin;

            const placeMeshOnWall = (geo, mat, inwardOffset = 0) => {
                const mesh = new THREE.Mesh(geo, mat);
                if (axis === 'z') {
                    mesh.rotation.y = -Math.PI / 2;
                    mesh.position.set(fixedCoord + inwardOffset, 0, 0);
                } else {
                    mesh.position.set(0, 0, fixedCoord + inwardOffset);
                }
                mesh.castShadow = true;
                mesh.receiveShadow = true;
                targetGroup.add(mesh);
                return mesh;
            };

            let coreRanges = [[spanMin, spanMax]];
            openings.forEach((op) => {
                const nextRanges = [];
                coreRanges.forEach(([r0, r1]) => {
                    if (r1 <= op.min || r0 >= op.max) {
                        nextRanges.push([r0, r1]);
                    } else {
                        if (r0 < op.min) nextRanges.push([r0, op.min]);
                        if (r1 > op.max) nextRanges.push([op.max, r1]);
                    }
                });
                coreRanges = nextRanges;
            });

            coreRanges.forEach(([c0, c1]) => {
                const segLen = c1 - c0;
                if (segLen <= 0.05) return;
                const segMid = (c0 + c1) / 2;
                const coreH = wallHeight - 0.22;
                const coreGeo = axis === 'z'
                    ? new THREE.BoxGeometry(0.22, coreH, segLen)
                    : new THREE.BoxGeometry(segLen, coreH, 0.22);
                const coreMesh = new THREE.Mesh(coreGeo, this.brickMaterials[1]);
                if (axis === 'z') {
                    coreMesh.position.set(fixedCoord - normalDir * 0.16, coreH / 2 + 0.08, segMid);
                } else {
                    coreMesh.position.set(segMid, coreH / 2 + 0.08, fixedCoord - normalDir * 0.16);
                }
                coreMesh.receiveShadow = true;
                targetGroup.add(coreMesh);
            });

            openings.forEach((op) => {
                if (op.maxY && op.maxY < wallHeight - 0.35) {
                    const lintelH = wallHeight - 0.22 - op.maxY;
                    const lintelLen = op.max - op.min;
                    const lintelMid = (op.min + op.max) / 2;
                    const lintelGeo = axis === 'z'
                        ? new THREE.BoxGeometry(0.22, lintelH, lintelLen)
                        : new THREE.BoxGeometry(lintelLen, lintelH, 0.22);
                    const lintelMesh = new THREE.Mesh(lintelGeo, this.brickMaterials[1]);
                    if (axis === 'z') {
                        lintelMesh.position.set(fixedCoord - normalDir * 0.16, op.maxY + lintelH / 2, lintelMid);
                    } else {
                        lintelMesh.position.set(lintelMid, op.maxY + lintelH / 2, fixedCoord - normalDir * 0.16);
                    }
                    targetGroup.add(lintelMesh);
                }
            });

            const rowH = (wallHeight - 0.45) / rows;
            for (let r = 0; r < rows; r++) {
                const rowMinY = 0.16 + r * rowH - 0.16;
                const stagger = (r % 2) * 0.65;
                let currentS = spanMin + stagger;

                if (stagger > 0.05) {
                    const initS0 = spanMin;
                    const initS1 = spanMin + stagger;
                    let blocked = false;
                    openings.forEach((op) => {
                        if (initS1 > op.min && initS0 < op.max && rowMinY < (op.maxY || wallHeight)) {
                            blocked = true;
                        }
                    });
                    if (!blocked) {
                        const bDepth = 0.25;
                        const bGeo = this.createSpanBrickGeometry(initS0, initS1, r, bDepth, rows, wallHeight);
                        const inward = axis === 'z' ? (normalDir === 1 ? 0.12 : -bDepth - 0.12) : (normalDir === 1 ? -0.12 : -bDepth + 0.12);
                        placeMeshOnWall(bGeo, this.brickMaterials[r % this.brickMaterials.length], inward);
                    }
                }

                while (currentS < spanMax - 0.08) {
                    const brickLen = Math.min(1.15 + rand() * 0.35, spanMax - currentS);
                    const rawS0 = currentS;
                    const rawS1 = currentS + brickLen;

                    let segments = [[rawS0, rawS1, null]];
                    openings.forEach((op) => {
                        const opTop = op.maxY !== undefined ? op.maxY : wallHeight + 1;
                        if (rowMinY < opTop) {
                            const nextSegs = [];
                            segments.forEach(([s0, s1, clampBot]) => {
                                if (s1 <= op.min || s0 >= op.max) {
                                    nextSegs.push([s0, s1, clampBot]);
                                } else {
                                    if (s0 < op.min - 0.04) nextSegs.push([s0, op.min, clampBot]);
                                    if (s1 > op.max + 0.04) nextSegs.push([op.max, s1, clampBot]);
                                    if (0.16 + (r + 1) * rowH - 0.18 > opTop + 0.08 && rawS0 >= op.min - 0.6 && rawS1 <= op.max + 0.6) {
                                        const ls0 = Math.max(s0, op.min);
                                        const ls1 = Math.min(s1, op.max);
                                        if (ls1 - ls0 > 0.12) nextSegs.push([ls0, ls1, opTop + 0.02]);
                                    }
                                }
                            });
                            segments = nextSegs;
                        }
                    });

                    segments.forEach(([segS0, segS1, yBotClamp]) => {
                        if (segS1 - segS0 < 0.08) return;
                        const brickDepth = 0.25 + rand() * 0.04;
                        const bGeo = this.createSpanBrickGeometry(segS0, segS1, r, brickDepth, rows, wallHeight, yBotClamp, null);
                        const mat = this.brickMaterials[(r + Math.floor(rand() * 4)) % this.brickMaterials.length];
                        const protrude = (rand() - 0.5) * 0.026;
                        const offset = axis === 'z'
                            ? (normalDir === -1 ? brickDepth / 2 + protrude : -brickDepth / 2 + protrude)
                            : (normalDir === 1 ? -brickDepth / 2 + protrude : -brickDepth / 2 + protrude);
                        placeMeshOnWall(bGeo, mat, offset);

                        const jointS = segS1;
                        const insideAnyOpening = openings.some(
                            (op) => jointS >= op.min - 0.03 && jointS <= op.max + 0.03 && rowMinY < (op.maxY || wallHeight)
                        );
                        if (jointS < spanMax - 0.08 && !insideAnyOpening) {
                            const vSeamGeo = this.createSpanBrickGeometry(
                                jointS - 0.026,
                                jointS + 0.026,
                                r,
                                0.275,
                                rows,
                                wallHeight,
                                yBotClamp,
                                null
                            );
                            const isSilver = (r + Math.round(jointS)) % 3 === 0;
                            const seamOffset = axis === 'z' ? 0.275 / 2 : -0.275 / 2;
                            placeMeshOnWall(vSeamGeo, isSilver ? this.silverMaterial : this.goldMaterial, seamOffset);
                        }
                    });

                    currentS += brickLen;
                }

                if (r > 0) {
                    const seamLowestY = 0.16 + r * rowH - 0.16;
                    let seamRanges = [[spanMin, spanMax]];
                    openings.forEach((op) => {
                        const opTop = op.maxY !== undefined ? op.maxY : wallHeight + 1;
                        if (seamLowestY < opTop + 0.04) {
                            const nextRanges = [];
                            seamRanges.forEach(([sr0, sr1]) => {
                                if (sr1 <= op.min || sr0 >= op.max) {
                                    nextRanges.push([sr0, sr1]);
                                } else {
                                    if (sr0 < op.min) nextRanges.push([sr0, op.min]);
                                    if (sr1 > op.max) nextRanges.push([op.max, sr1]);
                                }
                            });
                            seamRanges = nextRanges;
                        }
                    });

                    const useSilver = r % 3 === 1;
                    const seamMat = useSilver ? this.silverMaterial : this.goldMaterial;
                    const seamOffset = axis === 'z' ? 0.29 / 2 : -0.29 / 2;

                    seamRanges.forEach(([sr0, sr1]) => {
                        if (sr1 - sr0 < 0.08) return;
                        const seamGeo = this.createSpanSeamGeometry(sr0, sr1, r, 0.024, 0.29, rows, wallHeight);
                        placeMeshOnWall(seamGeo, seamMat, seamOffset);
                    });
                }
            }

            if (includeCrown) {
                const moldingBaseY = wallHeight - 0.28;
                const spanCenter = (spanMin + spanMax) / 2;
                const addCrownTier = (thick, height, yOff, inwardShift, mat) => {
                    const geo = axis === 'z'
                        ? new THREE.BoxGeometry(thick, height, totalSpan)
                        : new THREE.BoxGeometry(totalSpan, height, thick);
                    const mesh = new THREE.Mesh(geo, mat);
                    if (axis === 'z') {
                        mesh.position.set(fixedCoord + normalDir * inwardShift, moldingBaseY + yOff, spanCenter);
                    } else {
                        mesh.position.set(spanCenter, moldingBaseY + yOff, fixedCoord + normalDir * inwardShift);
                    }
                    targetGroup.add(mesh);
                };

                addCrownTier(0.44, 0.12, 0.0, 0.08, this.brickMaterials[1]);
                addCrownTier(0.48, 0.06, 0.09, 0.10, this.goldMaterial);
                addCrownTier(0.56, 0.15, 0.19, 0.14, this.brickMaterials[0]);
                addCrownTier(0.58, 0.04, 0.28, 0.15, this.silverMaterial);
            }
        }

        createHallwayAttachedModule() {
            const group = new THREE.Group();
            group.name = 'Hallway_Version_A_Attached';

            this.pathwayGroup = new THREE.Group();
            group.add(this.pathwayGroup);
            this.populateStraightPathwaySegment(this.pathwayGroup, {
                pathLength: 24.0,
                pathWidth: 3.8,
                rightCurbSegments: [
                    [-12.0, -2.25],
                    [0.55, 12.0]
                ],
                leftCurbSegments: [
                    [-12.0, 2.55],
                    [6.25, 12.0]
                ],
                includeSecretThreshold: true,
                seed: 42
            });

            this.wallsGroup = new THREE.Group();
            group.add(this.wallsGroup);
            const wallDistance = 2.42;

            this.populateArchitecturalBrickWall(this.wallsGroup, {
                axis: 'z',
                fixedCoord: -wallDistance,
                normalDir: 1,
                spanMin: -12.0,
                spanMax: 12.0,
                wallHeight: 3.9,
                rows: 9,
                openings: [{ min: 2.55, max: 6.25, maxY: 3.95 }],
                includeCrown: true,
                seed: 909
            });

            this.populateArchitecturalBrickWall(this.wallsGroup, {
                axis: 'z',
                fixedCoord: wallDistance,
                normalDir: -1,
                spanMin: -12.0,
                spanMax: 12.0,
                wallHeight: 3.9,
                rows: 9,
                openings: [{ min: -2.28, max: 0.58, maxY: 3.38 }],
                includeCrown: true,
                seed: 1217
            });

            this.buildArchitecturalCeiling(group, {
                minX: -2.6,
                maxX: 2.6,
                minZ: -12.0,
                maxZ: 12.0,
                heightY: 3.92,
                beamSpacing: 3.0,
                beamAlongX: true
            });

            [-9.0, -3.5, 2.0, 8.0].forEach((tz, idx) => {
                [-1, 1].forEach((side) => {
                    const light = new THREE.PointLight('#ff9d3b', 3.2, 9.5, 1.55);
                    light.position.set(side * 1.9, 2.55, tz);
                    group.add(light);
                    this.torchLights.push({ light, baseIntensity: 3.2, phase: idx * 1.3 + side });
                    this.queueDiamondFastener(side * 2.26, 2.2, tz, 0, side === 1 ? -Math.PI / 2 : Math.PI / 2, 0, 0.9);
                });
            });

            this.buildSecretChamber(group);
            this.buildCaveEntranceConnectorStub(group);
            this.buildMagicalStaircaseChamber(group, 0);

            return group;
        }

        /**
         * ZONE 4B (FIXED): Crystal Discovery Chamber & Connector Tunnel
         * Removed all protruding rock dodecahedrons & boulders that were clipping through the walls;
         * replaced with clean, flush sculpted architectural brick walls, gold/silver seams, and coffered ceilings.
         */
        buildCaveEntranceConnectorStub(parentGroup) {
            const stubGroup = new THREE.Group();
            stubGroup.name = 'Zone4B_Crystal_Discovery_Chamber';
            parentGroup.add(stubGroup);

            const branchZ = 4.4;
            const branchLen = 12.1; // x = -2.42 to -14.52
            const branchCenterX = -2.42 - branchLen / 2;
            const branchWidth = 3.8;

            // T-Junction Archway Pilasters framing the turn off Hallway A
            [2.55, 6.25].forEach((pz) => {
                const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.46, 3.85, 0.44), this.goldMaterial);
                jamb.position.set(-2.42, 1.92, pz);
                jamb.castShadow = true;
                stubGroup.add(jamb);

                const silverRib = new THREE.Mesh(new THREE.BoxGeometry(0.52, 3.85, 0.16), this.silverMaterial);
                silverRib.position.set(-2.42, 1.92, pz);
                stubGroup.add(silverRib);

                this.queueDiamondFastener(-2.18, 1.95, pz, 0, Math.PI / 2, 0, 1.0);
            });

            // Clean straight diamond-tiled pathway for the 12.1m connector tunnel
            const tunnelFloor = new THREE.Group();
            tunnelFloor.position.set(branchCenterX, 0, branchZ);
            tunnelFloor.rotation.y = Math.PI / 2;
            stubGroup.add(tunnelFloor);
            this.populateStraightPathwaySegment(tunnelFloor, {
                pathLength: branchLen,
                pathWidth: branchWidth,
                rightCurbSegments: [[-branchLen / 2, branchLen / 2]],
                leftCurbSegments: [[-branchLen / 2, branchLen / 2]],
                seed: 7171
            });

            // Clean sculpted architectural brick walls on both sides of the connector tunnel (ZERO clipping rocks!)
            [-1, 1].forEach((zSide, idx) => {
                this.populateArchitecturalBrickWall(stubGroup, {
                    axis: 'x',
                    fixedCoord: branchZ + zSide * 2.15,
                    normalDir: -zSide,
                    spanMin: -14.52,
                    spanMax: -2.42,
                    wallHeight: 3.9,
                    rows: 9,
                    openings: [],
                    includeCrown: true,
                    seed: 7210 + idx * 31
                });
            });

            this.buildArchitecturalCeiling(stubGroup, {
                minX: -14.6,
                maxX: -2.3,
                minZ: branchZ - 2.25,
                maxZ: branchZ + 2.25,
                heightY: 3.92,
                beamSpacing: 2.8,
                beamAlongX: false
            });

            // Stone-and-Gold Portal Arch at x = -14.52 leading into the Crystal Discovery Chamber
            [-1, 1].forEach((zSide) => {
                const pCol = new THREE.Mesh(new THREE.BoxGeometry(0.55, 3.9, 0.55), this.goldMaterial);
                pCol.position.set(-14.52, 1.95, branchZ + zSide * 2.0);
                stubGroup.add(pCol);
            });
            const pLint = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.35, 4.6), this.silverMaterial);
            pLint.position.set(-14.52, 3.85, branchZ);
            stubGroup.add(pLint);

            // Crystal Discovery Chamber (`x = -31.0` to `-14.52`, `z = -3.8` to `+12.6`, height `6.2m`)
            const cavMinX = -31.0;
            const cavMaxX = -14.52;
            const cavMinZ = -3.8;
            const cavMaxZ = 12.6;
            const cavCenterX = (cavMinX + cavMaxX) / 2;
            const cavWidthX = cavMaxX - cavMinX;
            const cavDepthZ = cavMaxZ - cavMinZ;
            const cavH = 6.2;

            // Clean Mortar + Diamond-Tiled Floor inside the Crystal Discovery Chamber
            const cavFloor = new THREE.Mesh(new THREE.BoxGeometry(cavWidthX, 0.35, cavDepthZ), this.mortarMaterial);
            cavFloor.position.set(cavCenterX, -0.175, branchZ);
            cavFloor.receiveShadow = true;
            stubGroup.add(cavFloor);

            const cavResin = new THREE.Mesh(new THREE.BoxGeometry(cavWidthX - 0.3, 0.07, cavDepthZ - 0.3), this.resinCoatMaterial);
            cavResin.position.set(cavCenterX, 0.045, branchZ);
            stubGroup.add(cavResin);

            const cTileGeo = new THREE.BoxGeometry(1.18, 0.08, 1.18);
            for (let tx = cavMinX + 1.4; tx <= cavMaxX - 1.2; tx += 1.72) {
                for (let tz = cavMinZ + 1.4; tz <= cavMaxZ - 1.2; tz += 1.72) {
                    const tile = new THREE.Mesh(cTileGeo, this.tileMaterials[Math.abs(Math.round(tx + tz)) % this.tileMaterials.length]);
                    tile.position.set(tx, 0.04, tz);
                    tile.rotation.y = Math.PI / 4;
                    tile.receiveShadow = true;
                    stubGroup.add(tile);
                }
            }

            // Clean Enclosed Sculpted Brick Walls on all 4 sides of the Crystal Discovery Chamber (ZERO rocks poking through!)
            // East wall (`x = -14.52`) with cleanly framed doorway opening (`z = 2.25` to `6.55`, `maxY = 3.92`)
            this.populateArchitecturalBrickWall(stubGroup, {
                axis: 'z',
                fixedCoord: cavMaxX,
                normalDir: -1,
                spanMin: cavMinZ,
                spanMax: cavMaxZ,
                wallHeight: cavH,
                rows: 12,
                openings: [{ min: branchZ - 2.15, max: branchZ + 2.15, maxY: 3.92 }],
                includeCrown: true,
                seed: 7301
            });
            // West wall (`x = -31.0`)
            this.populateArchitecturalBrickWall(stubGroup, {
                axis: 'z',
                fixedCoord: cavMinX,
                normalDir: 1,
                spanMin: cavMinZ,
                spanMax: cavMaxZ,
                wallHeight: cavH,
                rows: 12,
                openings: [],
                includeCrown: true,
                seed: 7315
            });
            // North & South walls (`z = -3.8`, `z = 12.6`)
            [-1, 1].forEach((zSide, idx) => {
                this.populateArchitecturalBrickWall(stubGroup, {
                    axis: 'x',
                    fixedCoord: zSide === -1 ? cavMinZ : cavMaxZ,
                    normalDir: -zSide,
                    spanMin: cavMinX,
                    spanMax: cavMaxX,
                    wallHeight: cavH,
                    rows: 12,
                    openings: [],
                    includeCrown: true,
                    seed: 7330 + idx * 23
                });
            });

            // Clean Coffered Ceiling over the Crystal Discovery Chamber (no hanging rock stalactites)
            this.buildArchitecturalCeiling(stubGroup, {
                minX: cavMinX,
                maxX: cavMaxX,
                minZ: cavMinZ,
                maxZ: cavMaxZ,
                heightY: cavH,
                beamSpacing: 3.2,
                beamAlongX: true
            });

            // Glowing Cyan & Amber Crystal Clusters neatly arranged in the four corners
            const crystalClusters = [
                [-28.5, 0.0, branchZ - 5.6, this.crystalCyanMat],
                [-28.5, 0.0, branchZ + 5.6, this.crystalAmberMat],
                [-17.2, 0.0, branchZ - 5.6, this.crystalCyanMat],
                [-17.2, 0.0, branchZ + 5.6, this.crystalAmberMat]
            ];
            crystalClusters.forEach(([cx, cy, cz, mat], cIdx) => {
                for (let k = 0; k < 4; k++) {
                    const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.45 + k * 0.14, 0), mat);
                    shard.scale.set(0.6, 2.3, 0.6);
                    shard.position.set(cx + (k - 1.5) * 0.42, cy + 0.65 + k * 0.18, cz + (k % 2) * 0.35);
                    shard.rotation.set((k - 1.5) * 0.22, cIdx + k, (k - 1) * 0.18);
                    stubGroup.add(shard);
                }
            });

            // Archaeological expedition plinth with interactive Parallel Realities Lore Tablet
            const tabletPedestal = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.95, 1.5), this.goldMaterial);
            tabletPedestal.position.set(-25.8, 0.475, branchZ);
            stubGroup.add(tabletPedestal);

            const loreTablet = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.35, 1.05), this.mythologyMaterials[3]);
            loreTablet.position.set(-25.8, 1.55, branchZ);
            loreTablet.rotation.z = -0.18;
            stubGroup.add(loreTablet);

            const cavLight1 = new THREE.PointLight('#22d3ee', 6.5, 18.0, 1.4);
            cavLight1.position.set(-24.5, 3.8, branchZ - 2.0);
            stubGroup.add(cavLight1);

            const cavLight2 = new THREE.PointLight('#fbbf24', 5.5, 16.0, 1.4);
            cavLight2.position.set(-20.5, 3.8, branchZ + 2.5);
            stubGroup.add(cavLight2);
        }

        buildSecretChamber(parentGroup = this.scene) {
            this.secretGroup = new THREE.Group();
            this.secretGroup.name = 'Zone4A_Secret_Treasure_Chamber';
            parentGroup.add(this.secretGroup);

            const doorCenterZ = -0.85;
            const doorWidth = 2.80;
            const doorHeight = 3.05;

            const frameTop = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.22, doorWidth + 0.44), this.goldMaterial);
            frameTop.position.set(2.54, doorHeight + 0.11, doorCenterZ);
            frameTop.castShadow = true;
            this.secretGroup.add(frameTop);

            const frameTopSilver = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.08, doorWidth + 0.52), this.silverMaterial);
            frameTopSilver.position.set(2.54, doorHeight + 0.26, doorCenterZ);
            this.secretGroup.add(frameTopSilver);

            [-1, 1].forEach((zSide) => {
                const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.64, doorHeight, 0.22), this.brickMaterials[0]);
                jamb.position.set(2.54, doorHeight / 2, doorCenterZ + zSide * (doorWidth / 2 + 0.11));
                jamb.castShadow = true;
                this.secretGroup.add(jamb);

                const goldTrim = new THREE.Mesh(new THREE.BoxGeometry(0.68, doorHeight, 0.06), this.goldMaterial);
                goldTrim.position.set(2.54, doorHeight / 2, doorCenterZ + zSide * (doorWidth / 2 + 0.01));
                this.secretGroup.add(goldTrim);

                this.queueDiamondFastener(2.2, 1.55, doorCenterZ + zSide * (doorWidth / 2 + 0.11), 0, -Math.PI / 2, 0, 0.9);
            });

            this.secretDoor = new THREE.Group();
            this.secretDoor.position.set(2.74, 0, doorCenterZ);
            this.secretGroup.add(this.secretDoor);

            const doorBackPlate = new THREE.Mesh(new THREE.BoxGeometry(0.16, doorHeight - 0.04, doorWidth - 0.08), this.brickMaterials[1]);
            doorBackPlate.position.set(0.04, doorHeight / 2, 0);
            doorBackPlate.castShadow = true;
            doorBackPlate.receiveShadow = true;
            doorBackPlate.userData.isSecretTrigger = true;
            this.secretDoor.add(doorBackPlate);

            const doorRows = 7;
            for (let dr = 0; dr < doorRows; dr++) {
                const dBrickGeo = this.createSpanBrickGeometry(-doorWidth / 2 + 0.06, doorWidth / 2 - 0.06, dr, 0.14, doorRows, doorHeight + 0.25);
                const dBrickMesh = new THREE.Mesh(dBrickGeo, this.brickMaterials[dr % this.brickMaterials.length]);
                dBrickMesh.rotation.y = -Math.PI / 2;
                dBrickMesh.position.set(0.02, 0, 0);
                dBrickMesh.castShadow = true;
                dBrickMesh.receiveShadow = true;
                dBrickMesh.userData.isSecretTrigger = true;
                this.secretDoor.add(dBrickMesh);

                if (dr > 0) {
                    const dSeamGeo = this.createSpanSeamGeometry(-doorWidth / 2 + 0.06, doorWidth / 2 - 0.06, dr, 0.02, 0.16, doorRows, doorHeight + 0.25);
                    const dSeamMesh = new THREE.Mesh(dSeamGeo, dr % 2 === 0 ? this.goldMaterial : this.silverMaterial);
                    dSeamMesh.rotation.y = -Math.PI / 2;
                    dSeamMesh.position.set(0.025, 0, 0);
                    dSeamMesh.userData.isSecretTrigger = true;
                    this.secretDoor.add(dSeamMesh);
                }
            }

            [-0.09, 0.14].forEach((xOff) => {
                const sealRing = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.68, 0.68), this.goldMaterial);
                sealRing.position.set(xOff, 1.52, 0);
                sealRing.rotation.x = Math.PI / 4;
                sealRing.userData.isSecretTrigger = true;
                this.secretDoor.add(sealRing);

                const sealCore = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.44, 0.44), this.arcaneMaterial);
                sealCore.position.set(xOff + (xOff < 0 ? -0.01 : 0.01), 1.52, 0);
                sealCore.rotation.x = Math.PI / 4;
                sealCore.userData.isSecretTrigger = true;
                this.secretDoor.add(sealCore);
            });

            const vestFloor = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.18, doorWidth + 0.2), this.tileMaterials[0]);
            vestFloor.position.set(2.85, -0.04, doorCenterZ);
            this.secretGroup.add(vestFloor);

            const roomW = 15.6;
            const roomD = 15.4;
            const roomH = 6.4;
            const roomStartX = 3.1;
            const roomCenterX = roomStartX + roomW / 2;

            const vaultFloor = new THREE.Mesh(new THREE.BoxGeometry(roomW, 0.24, roomD), this.mortarMaterial);
            vaultFloor.position.set(roomCenterX, -0.12, doorCenterZ);
            vaultFloor.receiveShadow = true;
            this.secretGroup.add(vaultFloor);

            const vaultResin = new THREE.Mesh(new THREE.BoxGeometry(roomW - 0.3, 0.08, roomD - 0.3), this.resinCoatMaterial);
            vaultResin.position.set(roomCenterX, 0.05, doorCenterZ);
            vaultResin.receiveShadow = true;
            this.secretGroup.add(vaultResin);

            const vTileSide = 1.35;
            const vTileGeo = new THREE.BoxGeometry(vTileSide, 0.1, vTileSide);
            for (let vx = 4.6; vx <= 17.2; vx += 2.1) {
                for (let vz = doorCenterZ - 6.3; vz <= doorCenterZ + 6.3; vz += 2.1) {
                    const vTile = new THREE.Mesh(vTileGeo, this.tileMaterials[Math.abs(Math.round(vx + vz)) % this.tileMaterials.length]);
                    vTile.position.set(vx, 0.05, vz);
                    vTile.rotation.y = Math.PI / 4;
                    vTile.receiveShadow = true;
                    this.secretGroup.add(vTile);
                }
            }

            this.buildArchitecturalCeiling(this.secretGroup, {
                minX: roomStartX,
                maxX: roomStartX + roomW,
                minZ: doorCenterZ - roomD / 2,
                maxZ: doorCenterZ + roomD / 2,
                heightY: roomH,
                beamSpacing: 3.1,
                beamAlongX: false
            });

            this.populateArchitecturalBrickWall(this.secretGroup, {
                axis: 'z',
                fixedCoord: roomStartX + 0.15,
                normalDir: 1,
                spanMin: doorCenterZ - roomD / 2,
                spanMax: doorCenterZ + roomD / 2,
                wallHeight: roomH,
                rows: 12,
                openings: [{ min: -2.28, max: 0.58, maxY: doorHeight + 0.28 }],
                includeCrown: true,
                seed: 4101
            });

            this.populateArchitecturalBrickWall(this.secretGroup, {
                axis: 'z',
                fixedCoord: roomStartX + roomW,
                normalDir: -1,
                spanMin: doorCenterZ - roomD / 2,
                spanMax: doorCenterZ + roomD / 2,
                wallHeight: roomH,
                rows: 12,
                openings: [],
                includeCrown: true,
                seed: 4202
            });

            [-1, 1].forEach((zSide, idx) => {
                const wallZ = doorCenterZ + zSide * (roomD / 2);
                this.populateArchitecturalBrickWall(this.secretGroup, {
                    axis: 'x',
                    fixedCoord: wallZ,
                    normalDir: -zSide,
                    spanMin: roomStartX,
                    spanMax: roomStartX + roomW,
                    wallHeight: roomH,
                    rows: 12,
                    openings: [],
                    includeCrown: true,
                    seed: 4300 + idx * 55
                });
            });

            const daisX = roomCenterX + 1.4;
            const daisTier1 = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.26, 8.6), this.goldMaterial);
            daisTier1.position.set(daisX, 0.13, doorCenterZ);
            daisTier1.receiveShadow = true;
            this.secretGroup.add(daisTier1);

            const daisTier2 = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.26, 6.8), this.silverMaterial);
            daisTier2.position.set(daisX, 0.39, doorCenterZ);
            daisTier2.receiveShadow = true;
            this.secretGroup.add(daisTier2);

            const daisTier3 = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.24, 4.8), this.goldMaterial);
            daisTier3.position.set(daisX, 0.64, doorCenterZ);
            daisTier3.receiveShadow = true;
            this.secretGroup.add(daisTier3);

            [-1, 1].forEach((cxSide) => {
                [-1, 1].forEach((czSide) => {
                    const colX = daisX + cxSide * 3.8;
                    const colZ = doorCenterZ + czSide * 4.6;
                    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.44, roomH - 0.3, 12), this.goldMaterial);
                    col.position.set(colX, (roomH - 0.3) / 2, colZ);
                    col.castShadow = true;
                    this.secretGroup.add(col);

                    const colRing = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.32, 12), this.silverMaterial);
                    colRing.position.set(colX, 1.4, colZ);
                    this.secretGroup.add(colRing);
                });
            });

            const buildTreasureChest = (x, y, z, rotY, isOpen, scale = 1.0) => {
                const chest = new THREE.Group();
                chest.position.set(x, y, z);
                chest.rotation.y = rotY;
                chest.scale.setScalar(scale);

                const base = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.45, 1.15), this.brickMaterials[0]);
                base.position.y = 0.225;
                base.castShadow = true;
                chest.add(base);

                const goldBands = new THREE.Mesh(new THREE.BoxGeometry(0.79, 0.48, 0.14), this.goldMaterial);
                goldBands.position.set(0, 0.24, -0.38);
                chest.add(goldBands);

                const goldBands2 = goldBands.clone();
                goldBands2.position.z = 0.38;
                chest.add(goldBands2);

                const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 1.16, 12, 1, false, 0, Math.PI), this.silverMaterial);
                lid.rotation.x = Math.PI / 2;
                lid.rotation.z = Math.PI / 2;
                lid.position.set(isOpen ? 0.26 : 0, isOpen ? 0.62 : 0.45, 0);
                if (isOpen) lid.rotation.y = -0.65;
                chest.add(lid);

                if (isOpen) {
                    const treasurePile = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 8), this.goldMaterial);
                    treasurePile.scale.set(0.95, 0.58, 1.5);
                    treasurePile.position.set(0, 0.46, 0);
                    chest.add(treasurePile);

                    const relic = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), this.arcaneMaterial);
                    relic.position.set(0, 1.15, 0);
                    chest.add(relic);
                    this.magicObjects.push({
                        mesh: relic,
                        baseY: 1.15,
                        amp: 0.1,
                        speed: 2.4,
                        phase: x * 0.3 + z * 0.3,
                        rotSpeed: 1.2
                    });
                }
                this.secretGroup.add(chest);
            };

            buildTreasureChest(daisX + 0.4, 0.76, doorCenterZ, 0, true, 1.35);
            buildTreasureChest(daisX - 0.5, 0.52, doorCenterZ - 2.1, 0.25, true, 1.1);
            buildTreasureChest(daisX - 0.5, 0.52, doorCenterZ + 2.1, -0.25, true, 1.1);
            buildTreasureChest(daisX + 1.1, 0.26, doorCenterZ - 3.4, 0.4, false, 1.05);
            buildTreasureChest(daisX + 1.1, 0.26, doorCenterZ + 3.4, -0.4, false, 1.05);

            [-5.6, 5.6].forEach((zOff, idx) => {
                const sidePedestal = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.24, 2.1), this.goldMaterial);
                sidePedestal.position.set(roomCenterX, 0.12, doorCenterZ + zOff);
                this.secretGroup.add(sidePedestal);

                const rot = idx === 0 ? Math.PI / 2 : -Math.PI / 2;
                buildTreasureChest(roomCenterX - 1.3, 0.24, doorCenterZ + zOff, rot, true, 1.05);
                buildTreasureChest(roomCenterX + 1.3, 0.24, doorCenterZ + zOff, rot, false, 1.05);
            });

            [
                [daisX - 1.6, 0.26, doorCenterZ - 0.9, 0.75],
                [daisX - 1.6, 0.26, doorCenterZ + 0.9, 0.75],
                [daisX + 2.1, 0.26, doorCenterZ, 0.95]
            ].forEach(([gx, gy, gz, gRad]) => {
                const mound = new THREE.Mesh(new THREE.SphereGeometry(gRad, 14, 10), this.goldMaterial);
                mound.scale.set(1.2, 0.42, 1.35);
                mound.position.set(gx, gy, gz);
                this.secretGroup.add(mound);
            });

            this.secretVaultLight = new THREE.PointLight('#fbbf24', 9.5, 24.0, 1.35);
            this.secretVaultLight.position.set(daisX, 4.4, doorCenterZ);
            this.secretGroup.add(this.secretVaultLight);

            this.secretVaultEntryLight = new THREE.PointLight('#ffae42', 5.5, 14.0, 1.4);
            this.secretVaultEntryLight.position.set(5.4, 3.2, doorCenterZ);
            this.secretGroup.add(this.secretVaultEntryLight);
        }

        buildMagicalStaircaseChamber(parentGroup = this.scene, zOffset = 0) {
            this.chamberGroup = new THREE.Group();
            this.chamberGroup.name = 'Zone2_Magical_Staircase_Chamber';
            this.chamberGroup.position.set(0, 0, zOffset);
            parentGroup.add(this.chamberGroup);

            const chamberStartZ = -12.0;
            const chamberDepth = 12.5;
            const chamberWidth = 10.6;
            const chamberHeight = 7.4;
            const chamberCenterZ = chamberStartZ - chamberDepth / 2;

            const atriumFloor = new THREE.Mesh(new THREE.BoxGeometry(chamberWidth, 0.25, chamberDepth), this.brickMaterials[1]);
            atriumFloor.position.set(0, -0.12, chamberCenterZ);
            atriumFloor.receiveShadow = true;
            this.chamberGroup.add(atriumFloor);

            this.buildArchitecturalCeiling(this.chamberGroup, {
                minX: -chamberWidth / 2,
                maxX: chamberWidth / 2,
                minZ: chamberStartZ - chamberDepth,
                maxZ: chamberStartZ,
                heightY: chamberHeight,
                beamSpacing: 3.1,
                beamAlongX: true
            });

            const outerOct = new THREE.Mesh(new THREE.RingGeometry(2.6, 3.05, 8), this.goldMaterial);
            outerOct.rotation.x = -Math.PI / 2;
            outerOct.position.set(0, 0.02, -14.8);
            this.chamberGroup.add(outerOct);

            const innerOct = new THREE.Mesh(new THREE.RingGeometry(1.75, 2.05, 8), this.silverMaterial);
            innerOct.rotation.x = -Math.PI / 2;
            innerOct.position.set(0, 0.03, -14.8);
            this.chamberGroup.add(innerOct);

            const floorRune = new THREE.Mesh(new THREE.CircleGeometry(1.65, 24), this.arcaneMaterial);
            floorRune.rotation.x = -Math.PI / 2;
            floorRune.position.set(0, 0.025, -14.8);
            this.chamberGroup.add(floorRune);

            [-1, 1].forEach((side, idx) => {
                const wingMin = side === -1 ? -chamberWidth / 2 : 2.42;
                const wingMax = side === -1 ? -2.42 : chamberWidth / 2;
                this.populateArchitecturalBrickWall(this.chamberGroup, {
                    axis: 'x',
                    fixedCoord: chamberStartZ,
                    normalDir: -1,
                    spanMin: wingMin,
                    spanMax: wingMax,
                    wallHeight: chamberHeight,
                    rows: 14,
                    openings: [],
                    includeCrown: true,
                    seed: 6100 + idx * 29
                });
            });

            const hallATransomGroup = new THREE.Group();
            hallATransomGroup.position.set(0, 3.9, 0);
            this.chamberGroup.add(hallATransomGroup);
            this.populateArchitecturalBrickWall(hallATransomGroup, {
                axis: 'x',
                fixedCoord: chamberStartZ,
                normalDir: -1,
                spanMin: -2.46,
                spanMax: 2.46,
                wallHeight: chamberHeight - 3.9,
                rows: 7,
                openings: [],
                includeCrown: true,
                seed: 6188
            });

            [-1, 1].forEach((side, idx) => {
                this.populateArchitecturalBrickWall(this.chamberGroup, {
                    axis: 'z',
                    fixedCoord: side * (chamberWidth / 2),
                    normalDir: -side,
                    spanMin: chamberStartZ - chamberDepth,
                    spanMax: chamberStartZ,
                    wallHeight: chamberHeight,
                    rows: 14,
                    openings: [],
                    includeCrown: true,
                    seed: 6200 + idx * 47
                });
            });

            const backZ = chamberStartZ - chamberDepth;
            this.populateArchitecturalBrickWall(this.chamberGroup, {
                axis: 'x',
                fixedCoord: backZ,
                normalDir: 1,
                spanMin: -chamberWidth / 2,
                spanMax: chamberWidth / 2,
                wallHeight: chamberHeight,
                rows: 14,
                openings: [{ min: 1.05, max: 3.75, maxY: 6.45 }],
                includeCrown: true,
                seed: 6355
            });

            const upperTransomSeal = new THREE.Mesh(new THREE.BoxGeometry(3.2, chamberHeight - 6.3, 0.65), this.brickMaterials[1]);
            upperTransomSeal.position.set(2.4, 6.3 + (chamberHeight - 6.3) / 2, backZ - 0.08);
            this.chamberGroup.add(upperTransomSeal);

            const stepRise = 0.26;
            const stepRun = 0.46;

            for (let i = 0; i < 7; i++) {
                const sy = (i + 1) * stepRise;
                const sz = -16.6 - i * stepRun;
                const tread = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, stepRun * 0.92), this.tileMaterials[i % this.tileMaterials.length]);
                tread.position.set(-2.4, sy, sz);
                tread.castShadow = true;
                this.chamberGroup.add(tread);

                const riser = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.08, stepRun * 0.75), this.arcaneMaterial);
                riser.position.set(-2.4, sy - 0.1, sz);
                this.chamberGroup.add(riser);

                this.magicObjects.push({ mesh: tread, baseY: sy, amp: 0.025, speed: 2.2, phase: i * 0.45, rotSpeed: 0 });
            }

            const midY = 7 * stepRise;
            const landing = new THREE.Mesh(new THREE.BoxGeometry(6.9, 0.22, 2.3), this.goldMaterial);
            landing.position.set(0, midY, -20.6);
            landing.receiveShadow = true;
            this.chamberGroup.add(landing);

            const landingDeck = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.1, 1.9), this.tileMaterials[2]);
            landingDeck.position.set(0, midY + 0.12, -20.6);
            this.chamberGroup.add(landingDeck);

            for (let j = 0; j < 7; j++) {
                const sy = midY + (j + 1) * stepRise;
                const sz = -21.75 - j * 0.34;
                const tread = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 0.32), this.tileMaterials[(j + 2) % this.tileMaterials.length]);
                tread.position.set(2.4, sy, sz);
                tread.castShadow = true;
                this.chamberGroup.add(tread);

                const riser = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.08, 0.26), this.arcaneMaterial);
                riser.position.set(2.4, sy - 0.1, sz);
                this.chamberGroup.add(riser);

                this.magicObjects.push({ mesh: tread, baseY: sy, amp: 0.025, speed: 2.2, phase: (j + 7) * 0.45, rotSpeed: 0 });
            }

            const topY = midY + 7 * stepRise;
            const portalX = 2.4;
            const portalZ = backZ + 0.35;

            const upperPortalDeck = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.24, 1.15), this.goldMaterial);
            upperPortalDeck.position.set(portalX, topY - 0.08, backZ + 0.25);
            upperPortalDeck.receiveShadow = true;
            this.chamberGroup.add(upperPortalDeck);

            [-1, 1].forEach((pSide) => {
                const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 2.75, 12), this.goldMaterial);
                col.position.set(portalX + pSide * 1.15, topY + 1.38, portalZ);
                this.chamberGroup.add(col);
                this.queueDiamondFastener(portalX + pSide * 1.15, topY + 1.4, portalZ + 0.28, 0, 0, 0, 0.9);
            });

            const toriiLint = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.26, 0.48), this.silverMaterial);
            toriiLint.position.set(portalX, topY + 2.75, portalZ);
            this.chamberGroup.add(toriiLint);

            const portalCurtainMat = new THREE.MeshBasicMaterial({
                color: '#38bdf8',
                transparent: true,
                opacity: 0.18,
                side: THREE.DoubleSide,
                depthWrite: false
            });
            const portalVeil = new THREE.Mesh(new THREE.PlaneGeometry(2.05, 2.6), portalCurtainMat);
            portalVeil.position.set(portalX, topY + 1.32, portalZ - 0.05);
            this.chamberGroup.add(portalVeil);

            [
                [-3.8, 2.4, -14.8],
                [3.8, 2.4, -14.8],
                [-3.8, 3.6, -19.2],
                [3.8, 4.4, -19.2]
            ].forEach(([ox, oy, oz], idx) => {
                const obelisk = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), idx % 2 === 0 ? this.goldMaterial : this.silverMaterial);
                obelisk.scale.set(0.7, 1.8, 0.7);
                obelisk.position.set(ox, oy, oz);
                this.chamberGroup.add(obelisk);
                this.magicObjects.push({ mesh: obelisk, baseY: oy, amp: 0.16, speed: 1.6, phase: idx * 1.1, rotSpeed: 0.7 });
            });

            this.arcaneStairLight = new THREE.PointLight('#22d3ee', 6.5, 16, 1.5);
            this.arcaneStairLight.position.set(0, 3.4, -18.5);
            this.chamberGroup.add(this.arcaneStairLight);

            this.exitPortalLight = new THREE.PointLight('#fbbf24', 7.5, 14, 1.4);
            this.exitPortalLight.position.set(portalX, topY + 1.6, portalZ + 1.0);
            this.chamberGroup.add(this.exitPortalLight);
        }

        createDetachedTJunctionModule() {
            const group = new THREE.Group();
            group.name = 'Detached_T_Junction_Module';

            const tCenterZ = 0.0;
            const wingInnerX = 2.42;
            const wingOuterX = 28.42;
            const wingLength = wingOuterX - wingInnerX;
            const stemLength = 14.0;
            const pathWidth = 3.8;
            const wallOffsetZ = 2.42;
            const diag = 1.22;
            const tileSide = diag / Math.SQRT2;
            const fullGeo = new THREE.BoxGeometry(tileSide, 0.12, tileSide);
            const rimGeo = new THREE.BoxGeometry(tileSide + 0.03, 0.09, tileSide + 0.03);

            const halfShape = new THREE.Shape();
            halfShape.moveTo(0, 0);
            halfShape.lineTo(tileSide, 0);
            halfShape.lineTo(0, tileSide);
            halfShape.closePath();
            const halfGeo = new THREE.ExtrudeGeometry(halfShape, {
                depth: 0.12,
                bevelEnabled: true,
                bevelThickness: 0.01,
                bevelSize: 0.01,
                bevelSegments: 2
            });
            halfGeo.rotateX(Math.PI / 2);

            const hubLenZ = 4.84;
            const hubBed = new THREE.Mesh(new THREE.BoxGeometry(4.84, 0.24, hubLenZ), this.mortarMaterial);
            hubBed.position.set(0, -0.12, tCenterZ);
            hubBed.receiveShadow = true;
            group.add(hubBed);

            const hubResin = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.095, hubLenZ - 0.04), this.resinCoatMaterial);
            hubResin.position.set(0, 0.072, tCenterZ);
            hubResin.receiveShadow = true;
            group.add(hubResin);

            for (let r = 0; r < 4; r++) {
                const z = -1.85 + r * diag;
                const isEven = r % 2 === 0;
                const xOffsets = isEven ? [-diag, 0, diag] : [-diag * 0.5, diag * 0.5];
                xOffsets.forEach((x, idx) => {
                    const tile = new THREE.Mesh(fullGeo, this.tileMaterials[(r * 3 + idx) % this.tileMaterials.length]);
                    tile.position.set(x, 0.06, z);
                    tile.rotation.y = Math.PI / 4;
                    tile.castShadow = true;
                    tile.receiveShadow = true;
                    group.add(tile);

                    const collar = new THREE.Mesh(rimGeo, (r + idx) % 2 === 0 ? this.goldMaterial : this.silverMaterial);
                    collar.position.set(x, 0.052, z);
                    collar.rotation.y = Math.PI / 4;
                    group.add(collar);
                });
            }

            // Crossbar back wall with opening at local x = [-28.0, -24.0] (World +24.0 to +28.0 after 180 deg rot)
            this.populateArchitecturalBrickWall(group, {
                axis: 'x',
                fixedCoord: tCenterZ - wallOffsetZ,
                normalDir: 1,
                spanMin: -wingOuterX,
                spanMax: wingOuterX,
                wallHeight: 3.9,
                rows: 9,
                openings: [{ min: -28.0, max: -24.0, maxY: 3.85 }],
                includeCrown: true,
                seed: 5300
            });

            const stemGroup = new THREE.Group();
            stemGroup.position.set(0, 0, wallOffsetZ + stemLength / 2);
            group.add(stemGroup);

            this.populateStraightPathwaySegment(stemGroup, {
                pathLength: stemLength,
                pathWidth,
                rightCurbSegments: [[-stemLength / 2, stemLength / 2]],
                leftCurbSegments: [[-stemLength / 2, stemLength / 2]],
                includeSecretThreshold: false,
                seed: 5412
            });

            [-1, 1].forEach((xSide, sIdx) => {
                this.populateArchitecturalBrickWall(group, {
                    axis: 'z',
                    fixedCoord: xSide * wingInnerX,
                    normalDir: -xSide,
                    spanMin: wallOffsetZ,
                    spanMax: wallOffsetZ + stemLength,
                    wallHeight: 3.9,
                    rows: 9,
                    openings: [],
                    includeCrown: true,
                    seed: 5450 + sIdx * 77
                });
            });

            [-1, 1].forEach((xSide) => {
                [-1, 1].forEach((zSide) => {
                    const cornerX = xSide * wingInnerX;
                    const cornerZ = tCenterZ + zSide * wallOffsetZ;

                    const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.52, 3.92, 0.52), this.goldMaterial);
                    pilaster.position.set(cornerX, 1.96, cornerZ);
                    pilaster.castShadow = true;
                    group.add(pilaster);

                    const silverFlute = new THREE.Mesh(new THREE.BoxGeometry(0.58, 3.92, 0.18), this.silverMaterial);
                    silverFlute.position.set(cornerX, 1.96, cornerZ);
                    group.add(silverFlute);
                });
            });

            [-1, 1].forEach((dirX, wIdx) => {
                const wingCenterX = dirX * (wingInnerX + wingLength / 2);
                const spanMinX = dirX === -1 ? -wingOuterX : wingInnerX;
                const spanMaxX = dirX === -1 ? -wingInnerX : wingOuterX;

                const wingBed = new THREE.Mesh(new THREE.BoxGeometry(wingLength, 0.24, pathWidth + 0.8), this.mortarMaterial);
                wingBed.position.set(wingCenterX, -0.12, tCenterZ);
                wingBed.receiveShadow = true;
                group.add(wingBed);

                const wingResin = new THREE.Mesh(new THREE.BoxGeometry(wingLength - 0.08, 0.095, pathWidth + 0.06), this.resinCoatMaterial);
                wingResin.position.set(wingCenterX, 0.072, tCenterZ);
                wingResin.receiveShadow = true;
                group.add(wingResin);

                const numCols = Math.floor(wingLength / diag);
                for (let c = 0; c < numCols; c++) {
                    const x = dirX * (wingInnerX + diag * 0.55 + c * diag);
                    const isEven = c % 2 === 0;
                    const zOffsets = isEven ? [-diag, 0, diag] : [-diag * 0.5, diag * 0.5];

                    zOffsets.forEach((dz, idx) => {
                        const mat = this.tileMaterials[(c * 3 + idx + wIdx) % this.tileMaterials.length];
                        const tile = new THREE.Mesh(fullGeo, mat);
                        tile.position.set(x, 0.06, tCenterZ + dz);
                        tile.rotation.y = Math.PI / 4;
                        tile.castShadow = true;
                        tile.receiveShadow = true;
                        group.add(tile);

                        const collar = new THREE.Mesh(rimGeo, (c + idx) % 3 === 0 ? this.silverMaterial : this.goldMaterial);
                        collar.position.set(x, 0.052, tCenterZ + dz);
                        collar.rotation.y = Math.PI / 4;
                        group.add(collar);
                    });

                    if (!isEven) {
                        [-1, 1].forEach((zSide, sIdx) => {
                            const mat = this.tileMaterials[(c + sIdx + 2) % this.tileMaterials.length];
                            const halfTile = new THREE.Mesh(halfGeo, mat);
                            halfTile.position.set(x, 0.12, tCenterZ + zSide * (diag * 1.48));
                            halfTile.rotation.y = zSide === -1 ? Math.PI / 4 : (-3 * Math.PI) / 4;
                            halfTile.castShadow = true;
                            halfTile.receiveShadow = true;
                            group.add(halfTile);
                        });
                    }
                }

                // Leave curb clear on local -X (`dirX === -1`) at the East Transition exit (`local x = -28.0` to `-24.0`, `zSide = -1`)
                [-1, 1].forEach((zSide) => {
                    const curbZ = tCenterZ + zSide * (pathWidth / 2 + 0.18);
                    if (dirX === -1 && zSide === -1) {
                        const partialLen = 23.58 - wingInnerX;
                        const partialMid = -(wingInnerX + partialLen / 2);
                        const curb = new THREE.Mesh(new THREE.BoxGeometry(partialLen, 0.19, 0.42), this.goldMaterial);
                        curb.position.set(partialMid, 0.095, curbZ);
                        group.add(curb);
                        const innerBead = new THREE.Mesh(new THREE.BoxGeometry(partialLen, 0.23, 0.08), this.silverMaterial);
                        innerBead.position.set(partialMid, 0.115, curbZ - zSide * 0.19);
                        group.add(innerBead);
                    } else {
                        const curb = new THREE.Mesh(new THREE.BoxGeometry(wingLength, 0.19, 0.42), this.goldMaterial);
                        curb.position.set(wingCenterX, 0.095, curbZ);
                        curb.castShadow = true;
                        curb.receiveShadow = true;
                        group.add(curb);

                        const innerBead = new THREE.Mesh(new THREE.BoxGeometry(wingLength, 0.23, 0.08), this.silverMaterial);
                        innerBead.position.set(wingCenterX, 0.115, curbZ - zSide * 0.19);
                        group.add(innerBead);
                    }
                });

                this.populateArchitecturalBrickWall(group, {
                    axis: 'x',
                    fixedCoord: tCenterZ + wallOffsetZ,
                    normalDir: -1,
                    spanMin: spanMinX,
                    spanMax: spanMaxX,
                    wallHeight: 3.9,
                    rows: 9,
                    openings: [],
                    includeCrown: true,
                    seed: 5100 + wIdx * 111
                });

                this.populateArchitecturalBrickWall(group, {
                    axis: 'z',
                    fixedCoord: dirX * wingOuterX,
                    normalDir: -dirX,
                    spanMin: tCenterZ - wallOffsetZ,
                    spanMax: tCenterZ + wallOffsetZ,
                    wallHeight: 3.9,
                    rows: 9,
                    openings: dirX === 1 ? [{ min: -1.85, max: 1.85, maxY: 3.65 }] : [],
                    includeCrown: true,
                    seed: 5500 + wIdx * 111
                });

                [9.0, 17.5, 25.5].forEach((dist, tIdx) => {
                    const light = new THREE.PointLight('#ff9d3b', 3.4, 10.5, 1.55);
                    light.position.set(dirX * dist, 2.55, tCenterZ);
                    group.add(light);
                    this.torchLights.push({ light, baseIntensity: 3.4, phase: tIdx * 1.4 + wIdx });
                });
            });

            return group;
        }

        /**
         * ZONE 5 (FIXED):
         * 1. Sealed the missing East wall around the doorway of 5W. Ancient Lunar Shrine (`x = -28.42`).
         * 2. Rebuilt the 5E. East Transition Corridor legs & corners with exact non-overlapping boundaries,
         *    aligned diamond tiles, and clean outer-only L-shaped gold/silver curbs.
         */
        buildConnectedTJunctionAssembly(parentGroup) {
            const tAssembly = new THREE.Group();
            tAssembly.name = 'Zone5_T_Junction_And_Transition';
            parentGroup.add(tAssembly);

            const tModule = this.createDetachedTJunctionModule();
            tModule.rotation.y = Math.PI;
            tModule.position.set(0, 0, 28.42);
            tAssembly.add(tModule);

            this.buildArchitecturalCeiling(tAssembly, {
                minX: -2.6, maxX: 2.6, minZ: 12.0, maxZ: 26.0, heightY: 3.92, beamSpacing: 2.8, beamAlongX: true
            });
            this.buildArchitecturalCeiling(tAssembly, {
                minX: -28.5, maxX: 28.5, minZ: 26.0, maxZ: 30.84, heightY: 3.92, beamSpacing: 3.2, beamAlongX: false
            });

            // ---------------------------------------------------------------------------------
            // 5W. WEST WING OPTIONAL ANCIENT LUNAR SHRINE (`x = -28.42` to `-40.5`, `z = 22.4` to `34.4`)
            // ---------------------------------------------------------------------------------
            const shrineMinX = -40.5;
            const shrineMaxX = -28.42;
            const shrineMinZ = 22.4;
            const shrineMaxZ = 34.4;
            const shrineMidX = (shrineMinX + shrineMaxX) / 2;
            const shrineMidZ = 28.42;
            const shrineH = 5.6;

            const shrineFloor = new THREE.Mesh(
                new THREE.BoxGeometry(shrineMaxX - shrineMinX, 0.24, shrineMaxZ - shrineMinZ),
                this.mortarMaterial
            );
            shrineFloor.position.set(shrineMidX, -0.12, shrineMidZ);
            shrineFloor.receiveShadow = true;
            tAssembly.add(shrineFloor);

            const shrineResin = new THREE.Mesh(
                new THREE.BoxGeometry(shrineMaxX - shrineMinX - 0.3, 0.08, shrineMaxZ - shrineMinZ - 0.3),
                this.resinCoatMaterial
            );
            shrineResin.position.set(shrineMidX, 0.05, shrineMidZ);
            tAssembly.add(shrineResin);

            for (let sx = -38.8; sx <= -30.0; sx += 1.8) {
                for (let sz = 24.0; sz <= 32.8; sz += 1.8) {
                    const st = new THREE.Mesh(
                        new THREE.BoxGeometry(1.18, 0.1, 1.18),
                        this.tileMaterials[Math.abs(Math.round(sx + sz)) % this.tileMaterials.length]
                    );
                    st.position.set(sx, 0.05, sz);
                    st.rotation.y = Math.PI / 4;
                    st.receiveShadow = true;
                    tAssembly.add(st);
                }
            }

            // West, North, South, AND East (around the doorway!) Perimeter Walls of Ancient Lunar Shrine
            this.populateArchitecturalBrickWall(tAssembly, {
                axis: 'z',
                fixedCoord: shrineMinX,
                normalDir: 1,
                spanMin: shrineMinZ,
                spanMax: shrineMaxZ,
                wallHeight: shrineH,
                rows: 11,
                openings: [],
                includeCrown: true,
                seed: 7101
            });
            // FIXED: Added the missing East wall (`x = -28.42`) sealing all space around & above the doorway opening!
            this.populateArchitecturalBrickWall(tAssembly, {
                axis: 'z',
                fixedCoord: shrineMaxX,
                normalDir: -1,
                spanMin: shrineMinZ,
                spanMax: shrineMaxZ,
                wallHeight: shrineH,
                rows: 11,
                openings: [{ min: shrineMidZ - 1.85, max: shrineMidZ + 1.85, maxY: 3.68 }],
                includeCrown: true,
                seed: 7111
            });
            // Gold/Silver doorway frame inside Lunar Shrine cleanly mating with the T-Junction hallway
            [-1.85, 1.85].forEach((dz) => {
                const jmb = new THREE.Mesh(new THREE.BoxGeometry(0.42, 3.72, 0.32), this.goldMaterial);
                jmb.position.set(shrineMaxX - 0.05, 1.86, shrineMidZ + dz);
                tAssembly.add(jmb);
            });
            const shrineLint = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.28, 4.1), this.silverMaterial);
            shrineLint.position.set(shrineMaxX - 0.05, 3.76, shrineMidZ);
            tAssembly.add(shrineLint);

            [-1, 1].forEach((zSide, idx) => {
                this.populateArchitecturalBrickWall(tAssembly, {
                    axis: 'x',
                    fixedCoord: zSide === -1 ? shrineMinZ : shrineMaxZ,
                    normalDir: -zSide,
                    spanMin: shrineMinX,
                    spanMax: shrineMaxX,
                    wallHeight: shrineH,
                    rows: 11,
                    openings: [],
                    includeCrown: true,
                    seed: 7120 + idx * 19
                });
            });

            this.buildArchitecturalCeiling(tAssembly, {
                minX: shrineMinX,
                maxX: shrineMaxX,
                minZ: shrineMinZ,
                maxZ: shrineMaxZ,
                heightY: shrineH,
                beamSpacing: 3.0,
                beamAlongX: false
            });

            const shrineRelief = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.6, 3.6), this.mythologyMaterials[1]);
            shrineRelief.position.set(shrineMinX + 0.25, 2.8, shrineMidZ);
            tAssembly.add(shrineRelief);

            const shrinePed = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.65, 0.65, 8), this.goldMaterial);
            shrinePed.position.set(-36.2, 0.325, shrineMidZ);
            tAssembly.add(shrinePed);

            const shrinePedTop = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.25, 8), this.silverMaterial);
            shrinePedTop.position.set(-36.2, 0.75, shrineMidZ);
            tAssembly.add(shrinePedTop);

            const lunarRelic = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), this.arcaneMaterial);
            lunarRelic.position.set(-36.2, 1.65, shrineMidZ);
            tAssembly.add(lunarRelic);
            this.magicObjects.push({ mesh: lunarRelic, baseY: 1.65, amp: 0.14, speed: 2.0, phase: 0.5, rotSpeed: 1.1 });

            const shrineLight = new THREE.PointLight('#38bdf8', 7.2, 16.0, 1.35);
            shrineLight.position.set(-35.8, 3.8, shrineMidZ);
            tAssembly.add(shrineLight);

            // ---------------------------------------------------------------------------------
            // 5E. EAST WING S-SHAPED TRANSITION CORRIDOR (FIXED NON-OVERLAPPING FLOOR & CURBS!)
            // Leg 1: x = 26.0, z = 30.84 to 37.08 (length 6.24)
            // Corner 1: x = [23.58..28.42], z = [37.08..41.92] (centered at 26.0, 39.5)
            // Leg 2: z = 39.5, x = 12.42 to 23.58 (length 11.16)
            // Corner 2: x = [7.58..12.42], z = [37.08..41.92] (centered at 10.0, 39.5)
            // Leg 3: x = 10.0, z = 41.92 to 46.0 (length 4.08)
            // ---------------------------------------------------------------------------------
            const leg1Len = 37.08 - 30.84; // 6.24
            const leg1 = new THREE.Group();
            leg1.position.set(26.0, 0, 30.84 + leg1Len / 2);
            tAssembly.add(leg1);
            this.populateStraightPathwaySegment(leg1, {
                pathLength: leg1Len,
                pathWidth: 3.8,
                rightCurbSegments: [[-leg1Len / 2, leg1Len / 2]],
                leftCurbSegments: [[-leg1Len / 2, leg1Len / 2]],
                seed: 7501
            });
            this.populateArchitecturalBrickWall(tAssembly, {
                axis: 'z',
                fixedCoord: 28.42,
                normalDir: -1,
                spanMin: 30.84,
                spanMax: 41.92,
                wallHeight: 3.9,
                rows: 9,
                openings: [],
                includeCrown: true,
                seed: 7510
            });
            this.populateArchitecturalBrickWall(tAssembly, {
                axis: 'z',
                fixedCoord: 23.58,
                normalDir: 1,
                spanMin: 30.84,
                spanMax: 37.08,
                wallHeight: 3.9,
                rows: 9,
                openings: [],
                includeCrown: true,
                seed: 7520
            });

            const leg2Len = 23.58 - 12.42; // 11.16
            const leg2 = new THREE.Group();
            leg2.position.set(18.0, 0, 39.5);
            leg2.rotation.y = Math.PI / 2;
            tAssembly.add(leg2);
            this.populateStraightPathwaySegment(leg2, {
                pathLength: leg2Len,
                pathWidth: 3.8,
                rightCurbSegments: [[-leg2Len / 2, leg2Len / 2]],
                leftCurbSegments: [[-leg2Len / 2, leg2Len / 2]],
                seed: 7530
            });
            this.populateArchitecturalBrickWall(tAssembly, {
                axis: 'x',
                fixedCoord: 37.08,
                normalDir: 1,
                spanMin: 7.58,
                spanMax: 23.58,
                wallHeight: 3.9,
                rows: 9,
                openings: [],
                includeCrown: true,
                seed: 7540
            });
            this.populateArchitecturalBrickWall(tAssembly, {
                axis: 'x',
                fixedCoord: 41.92,
                normalDir: -1,
                spanMin: 12.42,
                spanMax: 28.42,
                wallHeight: 3.9,
                rows: 9,
                openings: [],
                includeCrown: true,
                seed: 7550
            });

            const leg3Len = 46.0 - 41.92; // 4.08
            const leg3 = new THREE.Group();
            leg3.position.set(10.0, 0, 41.92 + leg3Len / 2);
            tAssembly.add(leg3);
            this.populateStraightPathwaySegment(leg3, {
                pathLength: leg3Len,
                pathWidth: 3.8,
                rightCurbSegments: [[-leg3Len / 2, leg3Len / 2]],
                leftCurbSegments: [[-leg3Len / 2, leg3Len / 2]],
                seed: 7560
            });
            this.populateArchitecturalBrickWall(tAssembly, {
                axis: 'z',
                fixedCoord: 7.58,
                normalDir: 1,
                spanMin: 37.08,
                spanMax: 46.0,
                wallHeight: 3.9,
                rows: 9,
                openings: [],
                includeCrown: true,
                seed: 7570
            });
            this.populateArchitecturalBrickWall(tAssembly, {
                axis: 'z',
                fixedCoord: 12.42,
                normalDir: -1,
                spanMin: 41.92,
                spanMax: 46.0,
                wallHeight: 3.9,
                rows: 9,
                openings: [],
                includeCrown: true,
                seed: 7580
            });

            // Clean Flush 4.84m x 4.84m Corner Junction Pads with Aligned Diamond Tiles & Outer-Only L-Curbs
            const diag = 1.22;
            const tileSide = diag / Math.SQRT2;
            const cTileGeo = new THREE.BoxGeometry(tileSide, 0.12, tileSide);
            const cRimGeo = new THREE.BoxGeometry(tileSide + 0.03, 0.09, tileSide + 0.03);

            [
                { jx: 26.0, jz: 39.5, outerX: 1, outerZ: 1 },  // Corner 1: closed on +X (East) and +Z (South)
                { jx: 10.0, jz: 39.5, outerX: -1, outerZ: -1 } // Corner 2: closed on -X (West) and -Z (North)
            ].forEach(({ jx, jz, outerX, outerZ }, jIdx) => {
                const cornerBed = new THREE.Mesh(new THREE.BoxGeometry(4.84, 0.24, 4.84), this.mortarMaterial);
                cornerBed.position.set(jx, -0.12, jz);
                cornerBed.receiveShadow = true;
                tAssembly.add(cornerBed);

                const cornerResin = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.095, 4.6), this.resinCoatMaterial);
                cornerResin.position.set(jx, 0.072, jz);
                cornerResin.receiveShadow = true;
                tAssembly.add(cornerResin);

                // Aligned 3-row diamond mosaic matching straight segments seamlessly
                for (let r = 0; r < 3; r++) {
                    const oz = (r - 1) * diag;
                    const xOffs = r % 2 === 0 ? [-diag, 0, diag] : [-diag * 0.5, diag * 0.5];
                    xOffs.forEach((ox, xi) => {
                        const cTile = new THREE.Mesh(cTileGeo, this.tileMaterials[(r * 3 + xi + jIdx) % this.tileMaterials.length]);
                        cTile.position.set(jx + ox, 0.06, jz + oz);
                        cTile.rotation.y = Math.PI / 4;
                        cTile.receiveShadow = true;
                        tAssembly.add(cTile);

                        const collar = new THREE.Mesh(cRimGeo, (r + xi) % 2 === 0 ? this.goldMaterial : this.silverMaterial);
                        collar.position.set(jx + ox, 0.052, jz + oz);
                        collar.rotation.y = Math.PI / 4;
                        tAssembly.add(collar);
                    });
                }

                // Outer-only L-shaped gold & silver curbs (NEVER crossing the walkable floor!)
                const curbOff = 1.9 + 0.18; // 2.08m from corner center
                const curbX = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.19, 4.84), this.goldMaterial);
                curbX.position.set(jx + outerX * curbOff, 0.095, jz);
                tAssembly.add(curbX);

                const curbZ = new THREE.Mesh(new THREE.BoxGeometry(4.84, 0.19, 0.42), this.goldMaterial);
                curbZ.position.set(jx, 0.095, jz + outerZ * curbOff);
                tAssembly.add(curbZ);
            });

            this.buildArchitecturalCeiling(tAssembly, {
                minX: 23.5, maxX: 28.5, minZ: 30.84, maxZ: 42.0, heightY: 3.92, beamSpacing: 2.8, beamAlongX: true
            });
            this.buildArchitecturalCeiling(tAssembly, {
                minX: 7.5, maxX: 28.5, minZ: 37.0, maxZ: 42.0, heightY: 3.92, beamSpacing: 3.0, beamAlongX: false
            });
            this.buildArchitecturalCeiling(tAssembly, {
                minX: 7.5, maxX: 12.5, minZ: 41.9, maxZ: 46.0, heightY: 3.92, beamSpacing: 2.6, beamAlongX: true
            });

            [
                [26.0, 2.55, 35.0],
                [18.0, 2.55, 39.5],
                [10.0, 2.55, 43.0]
            ].forEach(([lx, ly, lz], idx) => {
                const l = new THREE.PointLight('#ff9d3b', 3.8, 12.0, 1.5);
                l.position.set(lx, ly, lz);
                tAssembly.add(l);
                this.torchLights.push({ light: l, baseIntensity: 3.8, phase: idx * 1.7 });
            });
        }

        createHallwayStandaloneModule() {
            const group = new THREE.Group();
            group.name = 'Hallway_Version_B_Standalone';

            this.populateStraightPathwaySegment(group, {
                pathLength: 24.0,
                pathWidth: 3.8,
                rightCurbSegments: [[-12.0, 12.0]],
                leftCurbSegments: [[-12.0, 12.0]],
                includeSecretThreshold: false,
                seed: 142
            });

            const wallDistance = 2.42;

            this.populateArchitecturalBrickWall(group, {
                axis: 'z',
                fixedCoord: -wallDistance,
                normalDir: 1,
                spanMin: -12.0,
                spanMax: 12.0,
                wallHeight: 3.9,
                rows: 9,
                openings: [],
                includeCrown: true,
                seed: 2909
            });

            this.populateArchitecturalBrickWall(group, {
                axis: 'z',
                fixedCoord: wallDistance,
                normalDir: -1,
                spanMin: -12.0,
                spanMax: 12.0,
                wallHeight: 3.9,
                rows: 9,
                openings: [],
                includeCrown: true,
                seed: 3217
            });

            [-12.0, 12.0].forEach((endZ) => {
                [-1, 1].forEach((xSide) => {
                    const endPilaster = new THREE.Mesh(new THREE.BoxGeometry(0.48, 3.92, 0.48), this.goldMaterial);
                    endPilaster.position.set(xSide * wallDistance, 1.96, endZ);
                    endPilaster.castShadow = true;
                    group.add(endPilaster);

                    const endSilver = new THREE.Mesh(new THREE.BoxGeometry(0.54, 3.92, 0.16), this.silverMaterial);
                    endSilver.position.set(xSide * wallDistance, 1.96, endZ);
                    group.add(endSilver);
                });
            });

            [-8.5, -2.5, 3.5, 8.5].forEach((z, idx) => {
                [-1, 1].forEach((side) => {
                    const light = new THREE.PointLight('#ff9d3b', 3.2, 9.5, 1.6);
                    light.position.set(side * 1.95, 2.55, z);
                    group.add(light);
                    this.torchLights.push({ light, baseIntensity: 3.2, phase: idx * 1.1 + side });
                });
            });

            return group;
        }

        buildFirstCeremonialChamber(parentGroup) {
            const chamber = new THREE.Group();
            chamber.name = 'Zone6_First_Open_Ceremonial_Chamber';
            parentGroup.add(chamber);

            const cx = 0.0;
            const cz = 64.0;
            const wX = 42.0;
            const dZ = 36.0;
            const ceilH = 16.0;

            const floorBed = new THREE.Mesh(new THREE.BoxGeometry(wX, 0.4, dZ), this.mortarMaterial);
            floorBed.position.set(cx, -0.2, cz);
            floorBed.receiveShadow = true;
            chamber.add(floorBed);

            const floorResin = new THREE.Mesh(new THREE.BoxGeometry(wX - 1.0, 0.04, dZ - 1.0), this.resinCoatMaterial);
            floorResin.position.set(cx, 0.03, cz);
            chamber.add(floorResin);

            const diag = 1.65;
            const tileSide = diag / Math.SQRT2;
            const tileGeo = new THREE.BoxGeometry(tileSide * 0.96, 0.06, tileSide * 0.96);
            const transforms = [];
            const colors = [];
            const palette = [
                new THREE.Color('#8c7355'),
                new THREE.Color('#3b3632'),
                new THREE.Color('#b8a68e'),
                new THREE.Color('#64605c')
            ];

            for (let ix = -11; ix <= 11; ix++) {
                for (let iz = -9; iz <= 9; iz++) {
                    const tx = cx + ix * diag + (iz % 2 === 0 ? 0 : diag * 0.5);
                    const tz = cz + iz * (diag * 0.85);
                    if (tx < -13.2 && Math.abs(tz - cz) < 5.6) continue;
                    const d = new THREE.Object3D();
                    d.position.set(tx, 0.02, tz);
                    d.rotation.y = Math.PI / 4;
                    d.updateMatrix();
                    transforms.push(d.matrix.clone());
                    colors.push(palette[Math.abs(ix * 3 + iz * 5) % palette.length]);
                }
            }

            const instFloor = new THREE.InstancedMesh(tileGeo, this.instancedTileMaterial, transforms.length);
            instFloor.receiveShadow = true;
            transforms.forEach((m, i) => {
                instFloor.setMatrixAt(i, m);
                if (instFloor.setColorAt) instFloor.setColorAt(i, colors[i]);
            });
            instFloor.instanceMatrix.needsUpdate = true;
            if (instFloor.instanceColor) instFloor.instanceColor.needsUpdate = true;
            chamber.add(instFloor);

            const outerGoldRing = new THREE.Mesh(new THREE.RingGeometry(5.45, 6.05, 48), this.goldMaterial);
            outerGoldRing.rotation.x = -Math.PI / 2;
            outerGoldRing.position.set(cx, 0.06, cz);
            chamber.add(outerGoldRing);

            const midSilverRing = new THREE.Mesh(new THREE.RingGeometry(4.2, 4.55, 48), this.silverMaterial);
            midSilverRing.rotation.x = -Math.PI / 2;
            midSilverRing.position.set(cx, 0.065, cz);
            chamber.add(midSilverRing);

            const innerSealDisc = new THREE.Mesh(new THREE.CircleGeometry(4.2, 48), this.dragonSealMaterial);
            innerSealDisc.rotation.x = -Math.PI / 2;
            innerSealDisc.position.set(cx, 0.062, cz);
            chamber.add(innerSealDisc);

            this.populateArchitecturalBrickWall(chamber, {
                axis: 'x',
                fixedCoord: 46.0,
                normalDir: 1,
                spanMin: -21.0,
                spanMax: 21.0,
                wallHeight: ceilH,
                rows: 28,
                openings: [{ min: 7.58, max: 12.42, maxY: 4.1 }],
                includeCrown: true,
                seed: 8101
            });

            this.populateArchitecturalBrickWall(chamber, {
                axis: 'x',
                fixedCoord: 82.0,
                normalDir: -1,
                spanMin: -21.0,
                spanMax: 21.0,
                wallHeight: ceilH,
                rows: 28,
                openings: [{ min: -2.42, max: 2.42, maxY: 4.1 }],
                includeCrown: true,
                seed: 8102
            });

            [-1, 1].forEach((xSide, idx) => {
                this.populateArchitecturalBrickWall(chamber, {
                    axis: 'z',
                    fixedCoord: xSide * 21.0,
                    normalDir: -xSide,
                    spanMin: 46.0,
                    spanMax: 82.0,
                    wallHeight: ceilH,
                    rows: 28,
                    openings: [],
                    includeCrown: true,
                    seed: 8110 + idx * 33
                });
            });

            this.buildArchitecturalCeiling(chamber, {
                minX: -21.5, maxX: 21.5, minZ: 45.5, maxZ: 82.5, heightY: ceilH, beamSpacing: 4.5, beamAlongX: true
            });

            [
                [-14.0, 4.2, 46.3, 0, 0],
                [-4.0, 4.2, 46.3, 0, 2],
                [-12.0, 4.2, 81.7, Math.PI, 3],
                [12.0, 4.2, 81.7, Math.PI, 4]
            ].forEach(([rx, ry, rz, rotY, theme]) => {
                const panel = new THREE.Mesh(new THREE.BoxGeometry(4.4, 4.6, 0.25), this.mythologyMaterials[theme]);
                panel.position.set(rx, ry, rz);
                panel.rotation.y = rotY;
                chamber.add(panel);
                this.queueDiamondFastener(rx - 2.35, ry, rz + (rotY === 0 ? 0.15 : -0.15), 0, rotY, 0, 1.2);
                this.queueDiamondFastener(rx + 2.35, ry, rz + (rotY === 0 ? 0.15 : -0.15), 0, rotY, 0, 1.2);
            });

            [
                [-15.5, 51.5, true],
                [15.5, 51.5, true],
                [-15.5, 76.5, true],
                [15.5, 76.5, false]
            ].forEach(([px, pz, intact], idx) => {
                const h = intact ? 15.6 : 5.4;
                const col = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.82, h, 14), this.brickMaterials[idx % this.brickMaterials.length]);
                col.position.set(px, h / 2, pz);
                col.castShadow = true;
                chamber.add(col);

                const baseBand = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 0.55, 14), this.goldMaterial);
                baseBand.position.set(px, 0.275, pz);
                chamber.add(baseBand);

                if (!intact) {
                    const fallenDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.72, 2.8, 12), this.brickMaterials[2]);
                    fallenDrum.rotation.z = Math.PI / 2;
                    fallenDrum.rotation.y = 0.5;
                    fallenDrum.position.set(px - 2.4, 0.68, pz - 1.5);
                    chamber.add(fallenDrum);
                }
            });

            const poolRim = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.28, 10.6), this.goldMaterial);
            poolRim.position.set(-16.8, 0.14, cz);
            chamber.add(poolRim);

            const poolWater = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 9.8), this.waterPoolMat);
            poolWater.rotation.x = -Math.PI / 2;
            poolWater.position.set(-16.8, 0.22, cz);
            chamber.add(poolWater);

            [-5.2, 5.2].forEach((dz, i) => {
                const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.6, 0), i === 0 ? this.crystalCyanMat : this.crystalAmberMat);
                c.scale.set(0.65, 2.2, 0.65);
                c.position.set(-18.6, 0.9, cz + dz);
                chamber.add(c);
            });

            this.spawnMarkersGroup = new THREE.Group();
            this.spawnMarkersGroup.name = 'Configurable_Enemy_Spawn_Markers';
            chamber.add(this.spawnMarkersGroup);

            const spawnConfigs = [
                { x: -7.5, z: 57.5, color: '#ef4444' },
                { x:  7.5, z: 57.5, color: '#ef4444' },
                { x:  0.0, z: 64.0, color: '#f59e0b' },
                { x: -8.5, z: 71.0, color: '#38bdf8' },
                { x:  8.5, z: 71.0, color: '#38bdf8' }
            ];

            spawnConfigs.forEach((sp, sIdx) => {
                const ringMat = new THREE.MeshBasicMaterial({ color: sp.color, transparent: true, opacity: 0.65, side: THREE.DoubleSide });
                const ring = new THREE.Mesh(new THREE.RingGeometry(0.68, 0.88, 24), ringMat);
                ring.rotation.x = -Math.PI / 2;
                ring.position.set(sp.x, 0.09, sp.z);
                this.spawnMarkersGroup.add(ring);

                const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), ringMat);
                beacon.position.set(sp.x, 0.65, sp.z);
                this.spawnMarkersGroup.add(beacon);
                this.magicObjects.push({ mesh: beacon, baseY: 0.65, amp: 0.12, speed: 2.5, phase: sIdx * 0.9, rotSpeed: 1.6 });
            });

            const chamberMainLight = new THREE.PointLight('#ffd89b', 11.0, 52.0, 1.25);
            chamberMainLight.position.set(cx, 12.5, cz);
            chamber.add(chamberMainLight);

            const poolGlowLight = new THREE.PointLight('#22d3ee', 6.5, 18.0, 1.4);
            poolGlowLight.position.set(-16.5, 2.4, cz);
            chamber.add(poolGlowLight);
        }

        buildConnectedHallwayB(parentGroup) {
            const hallBWrapper = new THREE.Group();
            hallBWrapper.name = 'Zone7_Hallway_Version_B_Connected';
            parentGroup.add(hallBWrapper);

            const baseHallB = this.createHallwayStandaloneModule();
            baseHallB.position.set(0, 0, 94.0);
            hallBWrapper.add(baseHallB);

            this.buildArchitecturalCeiling(hallBWrapper, {
                minX: -2.6, maxX: 2.6, minZ: 82.0, maxZ: 106.0, heightY: 3.92, beamSpacing: 3.0, beamAlongX: true
            });

            [86.5, 94.0, 101.5].forEach((pz, idx) => {
                [-1, 1].forEach((side) => {
                    const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.45, 1.45), this.mythologyMaterials[idx === 2 ? 0 : 1]);
                    plaque.position.set(side * 2.24, 2.35, pz);
                    hallBWrapper.add(plaque);

                    this.queueDiamondFastener(side * 2.22, 1.35, pz, 0, side === 1 ? -Math.PI / 2 : Math.PI / 2, 0, 0.95);
                });

                const warmLight = new THREE.PointLight(idx === 2 ? '#f97316' : '#fb923c', 3.4 + idx * 0.9, 11.0, 1.45);
                warmLight.position.set(0, 3.1, pz);
                hallBWrapper.add(warmLight);
            });
        }

        buildBossPreparationArea(parentGroup) {
            const prep = new THREE.Group();
            prep.name = 'Zone8_9_Boss_Preparation_And_Gate';
            parentGroup.add(prep);

            const minZ = 106.0;
            const maxZ = 118.0;
            const midZ = 112.0;
            const halfW = 6.0;
            const prepH = 8.8;

            const floor = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2, 0.3, maxZ - minZ), this.mortarMaterial);
            floor.position.set(0, -0.15, midZ);
            floor.receiveShadow = true;
            prep.add(floor);

            for (let ix = -3; ix <= 3; ix++) {
                for (let iz = -3; iz <= 3; iz++) {
                    const tile = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.08, 1.18), this.tileMaterials[Math.abs(ix + iz) % this.tileMaterials.length]);
                    tile.position.set(ix * 1.45, 0.04, midZ + iz * 1.45);
                    tile.rotation.y = Math.PI / 4;
                    tile.receiveShadow = true;
                    prep.add(tile);
                }
            }

            this.populateArchitecturalBrickWall(prep, {
                axis: 'x',
                fixedCoord: minZ,
                normalDir: 1,
                spanMin: -halfW,
                spanMax: halfW,
                wallHeight: prepH,
                rows: 16,
                openings: [{ min: -2.42, max: 2.42, maxY: 4.0 }],
                includeCrown: true,
                seed: 9101
            });

            [-1, 1].forEach((side, idx) => {
                this.populateArchitecturalBrickWall(prep, {
                    axis: 'z',
                    fixedCoord: side * halfW,
                    normalDir: -side,
                    spanMin: minZ,
                    spanMax: maxZ,
                    wallHeight: prepH,
                    rows: 16,
                    openings: [],
                    includeCrown: true,
                    seed: 9110 + idx * 17
                });
            });

            this.populateArchitecturalBrickWall(prep, {
                axis: 'x',
                fixedCoord: maxZ,
                normalDir: -1,
                spanMin: -halfW,
                spanMax: halfW,
                wallHeight: prepH,
                rows: 16,
                openings: [{ min: -3.2, max: 3.2, maxY: 7.2 }],
                includeCrown: true,
                seed: 9130
            });

            const gateTransomSeal = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2 + 0.4, prepH - 7.15, 0.75), this.brickMaterials[1]);
            gateTransomSeal.position.set(0, 7.15 + (prepH - 7.15) / 2, maxZ + 0.15);
            prep.add(gateTransomSeal);

            this.buildArchitecturalCeiling(prep, {
                minX: -halfW, maxX: halfW, minZ, maxZ, heightY: prepH, beamSpacing: 3.0, beamAlongX: true
            });

            const cpRing = new THREE.Mesh(new THREE.RingGeometry(1.4, 1.75, 32), this.goldMaterial);
            cpRing.rotation.x = -Math.PI / 2;
            cpRing.position.set(0, 0.06, 111.0);
            prep.add(cpRing);

            this.checkpointSealMesh = new THREE.Mesh(new THREE.CircleGeometry(1.38, 32), this.arcaneMaterial);
            this.checkpointSealMesh.rotation.x = -Math.PI / 2;
            this.checkpointSealMesh.position.set(0, 0.055, 111.0);
            prep.add(this.checkpointSealMesh);

            [-3.8, 3.8].forEach((bx, idx) => {
                const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.85, 1.35, 8), this.goldMaterial);
                ped.position.set(bx, 0.675, 115.2);
                prep.add(ped);

                const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.45, 0.45, 12), this.silverMaterial);
                bowl.position.set(bx, 1.55, 115.2);
                prep.add(bowl);

                const flame = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 1), this.crystalAmberMat);
                flame.scale.set(0.8, 1.6, 0.8);
                flame.position.set(bx, 2.05, 115.2);
                prep.add(flame);
                this.magicObjects.push({ mesh: flame, baseY: 2.05, amp: 0.08, speed: 4.5, phase: idx * 2.1, rotSpeed: 2.2 });

                const brazierLight = new THREE.PointLight('#ff9d3b', 6.5, 16.0, 1.35);
                brazierLight.position.set(bx, 2.9, 115.2);
                prep.add(brazierLight);
                this.torchLights.push({ light: brazierLight, baseIntensity: 6.5, phase: idx });
            });

            // Monumental Open Dragon Sanctuary Double Pylon Gate (`z = 118.0`)
            [-3.45, 3.45].forEach((gx) => {
                const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.95, 7.6, 1.15), this.goldMaterial);
                pylon.position.set(gx, 3.8, 118.0);
                pylon.castShadow = true;
                prep.add(pylon);

                for (let fy = 1.2; fy <= 6.8; fy += 1.4) {
                    this.queueDiamondFastener(gx, fy, 117.4, 0, Math.PI, 0, 1.25);
                    this.queueDiamondFastener(gx, fy, 118.6, 0, 0, 0, 1.25);
                }
            });

            const gateLintel = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.85, 1.25), this.goldMaterial);
            gateLintel.position.set(0, 7.45, 118.0);
            prep.add(gateLintel);

            const gateDragonPlaque = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.15, 1.32), this.mythologyMaterials[0]);
            gateDragonPlaque.position.set(0, 7.55, 118.0);
            prep.add(gateDragonPlaque);

            const barrierMat = new THREE.MeshBasicMaterial({
                color: '#f59e0b',
                transparent: true,
                opacity: 0.34,
                side: THREE.DoubleSide,
                depthWrite: false
            });
            this.bossCombatBarrier = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 7.2), barrierMat);
            this.bossCombatBarrier.position.set(0, 3.6, 118.6);
            this.bossCombatBarrier.visible = false;
            prep.add(this.bossCombatBarrier);
        }

        /**
         * ZONE 10 & 11 (FIXED): Golden Dragon Sanctum
         * Cut an exact doorway arc out of the lower perimeter cylinder (`y = 0` to `7.2m`) and the
         * `3.8m` gold ring band at `theta = PI` (`z = 118.0`) so the open area doorway is 100% clear
         * and unobstructed from BOTH sides (no wall or gold bar crossing the doorway).
         */
        buildGoldenDragonSanctum(parentGroup) {
            const sanctum = new THREE.Group();
            sanctum.name = 'Zone10_11_Golden_Dragon_Sanctum';
            parentGroup.add(sanctum);

            const cx = 0.0;
            const cz = 178.0;
            const maxCeilH = 55.0;

            const subFloor = new THREE.Mesh(new THREE.BoxGeometry(142.0, 0.6, 122.0), this.obsidianMaterial);
            subFloor.position.set(cx, -0.3, cz);
            subFloor.receiveShadow = true;
            sanctum.add(subFloor);

            const diag = 2.8;
            const tileSide = diag / Math.SQRT2;
            const tileGeo = new THREE.BoxGeometry(tileSide * 0.96, 0.05, tileSide * 0.96);
            const tileMatrices = [];
            const tileColors = [];
            const palette = [
                new THREE.Color('#2b2724'),
                new THREE.Color('#8c704f'),
                new THREE.Color('#b5a48b'),
                new THREE.Color('#5a5652')
            ];

            for (let ix = -17; ix <= 17; ix++) {
                for (let iz = -15; iz <= 15; iz++) {
                    const tx = cx + ix * diag + (iz % 2 === 0 ? 0 : diag * 0.5);
                    const tz = cz + iz * (diag * 0.9);
                    const distFromSeal = Math.hypot(tx - cx, tz - cz);
                    if (distFromSeal < 23.2) continue;
                    if (tz > 208.0 && Math.abs(tx) < 13.0) continue;

                    const dummy = new THREE.Object3D();
                    dummy.position.set(tx, 0.015, tz);
                    dummy.rotation.y = Math.PI / 4;
                    dummy.updateMatrix();
                    tileMatrices.push(dummy.matrix.clone());
                    tileColors.push(palette[Math.abs(ix * 7 + iz * 11) % palette.length]);
                }
            }

            const sanctumTileMesh = new THREE.InstancedMesh(tileGeo, this.instancedTileMaterial, tileMatrices.length);
            sanctumTileMesh.receiveShadow = true;
            tileMatrices.forEach((m, i) => {
                sanctumTileMesh.setMatrixAt(i, m);
                if (sanctumTileMesh.setColorAt) sanctumTileMesh.setColorAt(i, tileColors[i]);
            });
            sanctumTileMesh.instanceMatrix.needsUpdate = true;
            if (sanctumTileMesh.instanceColor) sanctumTileMesh.instanceColor.needsUpdate = true;
            sanctum.add(sanctumTileMesh);

            const sealDisc = new THREE.Mesh(new THREE.CircleGeometry(24.0, 96), this.dragonSealMaterial);
            sealDisc.rotation.x = -Math.PI / 2;
            sealDisc.position.set(cx, 0.03, cz);
            sanctum.add(sealDisc);

            const sealOuterGoldTrim = new THREE.Mesh(new THREE.RingGeometry(23.85, 24.45, 96), this.goldMaterial);
            sealOuterGoldTrim.rotation.x = -Math.PI / 2;
            sealOuterGoldTrim.position.set(cx, 0.035, cz);
            sanctum.add(sealOuterGoldTrim);

            for (let c = 0; c < 12; c++) {
                const ang = (c / 12) * Math.PI * 2 + Math.PI / 12;
                const colX = cx + Math.cos(ang) * 46.5;
                const colZ = cz + Math.sin(ang) * 41.5;
                if (colZ < 142.0 && Math.abs(colX) < 9.0) continue;
                if (colZ > 206.0 && Math.abs(colX) < 16.0) continue;

                const colH = 16.5;
                const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.2, 2.6), this.goldMaterial);
                plinth.position.set(colX, 0.6, colZ);
                sanctum.add(plinth);

                const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.18, colH, 16), this.brickMaterials[c % this.brickMaterials.length]);
                shaft.position.set(colX, 1.2 + colH / 2, colZ);
                shaft.castShadow = true;
                sanctum.add(shaft);

                [4.5, 9.5, 14.5].forEach((by, bIdx) => {
                    const band = new THREE.Mesh(new THREE.CylinderGeometry(1.16, 1.16, 0.38, 16), bIdx === 1 ? this.silverMaterial : this.goldMaterial);
                    band.position.set(colX, by, colZ);
                    sanctum.add(band);
                });
                for (let f = 0; f < 4; f++) {
                    const fa = (f / 4) * Math.PI * 2;
                    this.queueDiamondFastener(colX + Math.cos(fa) * 1.18, 7.0, colZ + Math.sin(fa) * 1.18, 0, -fa + Math.PI / 2, 0, 1.65);
                }

                const capital = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.95, 2.8), this.goldMaterial);
                capital.position.set(colX, 1.2 + colH + 0.45, colZ);
                sanctum.add(capital);
            }

            [-56.0, 56.0].forEach((px, sideIdx) => {
                const plat = new THREE.Mesh(new THREE.BoxGeometry(10.0, 3.8, 44.0), this.brickMaterials[1]);
                plat.position.set(px, 1.9, cz - 4.0);
                plat.receiveShadow = true;
                sanctum.add(plat);

                const platGoldTrim = new THREE.Mesh(new THREE.BoxGeometry(10.3, 0.35, 44.3), this.goldMaterial);
                platGoldTrim.position.set(px, 3.85, cz - 4.0);
                sanctum.add(platGoldTrim);

                [-14.0, 0.0, 14.0].forEach((dz, mIdx) => {
                    const relief = new THREE.Mesh(new THREE.BoxGeometry(0.45, 9.5, 8.5), this.mythologyMaterials[(sideIdx * 3 + mIdx) % 6]);
                    relief.position.set(px + (px < 0 ? -4.8 : 4.8), 9.2, cz - 4.0 + dz);
                    sanctum.add(relief);
                });
            });

            // FIXED: Split oval perimeter cylinder so the North entrance doorway (`theta = PI`, `y = 0..7.2m`)
            // is completely open with ZERO blocking wall or horizontal gold bar across the door!
            const smoothWallMat = this.brickMaterials[1].clone();
            smoothWallMat.side = THREE.BackSide;
            const gateHalfTheta = 0.048; // ~3.36m half-width at R=70m, mating cleanly inside the golden gate pylons at x=±3.45m

            // Lower perimeter wall (`y = 0` to `7.2m`) with exact cutout at the North Sanctuary Gate
            const lowerPerimeter = new THREE.Mesh(
                new THREE.CylinderGeometry(70.0, 70.0, 7.2, 72, 1, true, Math.PI + gateHalfTheta, Math.PI * 2 - gateHalfTheta * 2),
                smoothWallMat
            );
            lowerPerimeter.scale.set(1.0, 1.0, 60.0 / 70.0);
            lowerPerimeter.position.set(cx, 3.6, cz);
            lowerPerimeter.receiveShadow = true;
            sanctum.add(lowerPerimeter);

            // Upper perimeter wall (`y = 7.2m` to `59.0m`) completely solid above the doorway
            const upperH = maxCeilH + 4.0 - 7.2;
            const upperPerimeter = new THREE.Mesh(
                new THREE.CylinderGeometry(70.0, 70.0, upperH, 72, 1, true),
                smoothWallMat
            );
            upperPerimeter.scale.set(1.0, 1.0, 60.0 / 70.0);
            upperPerimeter.position.set(cx, 7.2 + upperH / 2, cz);
            upperPerimeter.receiveShadow = true;
            sanctum.add(upperPerimeter);

            // Dado & cornice bands (3.8m band also leaves the North doorway open!)
            [3.8, 16.5, 32.0].forEach((bandY, bIdx) => {
                const bandMat = (bIdx === 1 ? this.silverMaterial : this.goldMaterial).clone();
                bandMat.side = THREE.BackSide;
                const ringGeo = bIdx === 0
                    ? new THREE.CylinderGeometry(69.85, 69.85, 0.65, 72, 1, true, Math.PI + gateHalfTheta, Math.PI * 2 - gateHalfTheta * 2)
                    : new THREE.CylinderGeometry(69.85, 69.85, 0.65, 72, 1, true);
                const ringBand = new THREE.Mesh(ringGeo, bandMat);
                ringBand.scale.set(1.0, 1.0, 60.0 / 70.0);
                ringBand.position.set(cx, bandY, cz);
                sanctum.add(ringBand);
            });

            // Complete 55m Vaulted Ceiling Dome & Golden Structural Arches
            const domeCap = new THREE.Mesh(new THREE.CylinderGeometry(52.0, 74.0, 14.0, 32), this.brickMaterials[1]);
            domeCap.position.set(cx, maxCeilH + 4.0, cz);
            sanctum.add(domeCap);

            [0, Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4].forEach((rotY) => {
                const archRib = new THREE.Mesh(new THREE.TorusGeometry(54.0, 0.85, 8, 36, Math.PI), this.goldMaterial);
                archRib.position.set(cx, 12.0, cz);
                archRib.rotation.y = rotY;
                sanctum.add(archRib);
            });

            const oculusKeystone = new THREE.Mesh(new THREE.CylinderGeometry(9.5, 11.0, 1.4, 16), this.goldMaterial);
            oculusKeystone.position.set(cx, maxCeilH - 0.5, cz);
            sanctum.add(oculusKeystone);

            const oculusSeal = new THREE.Mesh(new THREE.CircleGeometry(8.8, 24), this.arcaneMaterial);
            oculusSeal.rotation.x = Math.PI / 2;
            oculusSeal.position.set(cx, maxCeilH - 1.25, cz);
            sanctum.add(oculusSeal);

            // ZONE 11: DRAGON RESTING PLATFORM (`24m x 20m` at `(0, 3.6m, 220.0)`)
            const platY = 3.6;
            const platZ = 220.0;
            const platW = 24.0;
            const platD = 20.0;

            const restingDais = new THREE.Mesh(new THREE.BoxGeometry(platW, platY, platD), this.obsidianMaterial);
            restingDais.position.set(cx, platY / 2, platZ);
            restingDais.castShadow = true;
            restingDais.receiveShadow = true;
            sanctum.add(restingDais);

            const daisGoldBorder = new THREE.Mesh(new THREE.BoxGeometry(platW + 0.5, 0.36, platD + 0.5), this.goldMaterial);
            daisGoldBorder.position.set(cx, platY + 0.02, platZ);
            sanctum.add(daisGoldBorder);

            const daisTopDeck = new THREE.Mesh(new THREE.BoxGeometry(platW - 0.6, 0.14, platD - 0.6), this.tileMaterials[1]);
            daisTopDeck.position.set(cx, platY + 0.14, platZ);
            daisTopDeck.receiveShadow = true;
            sanctum.add(daisTopDeck);

            const numSteps = 12;
            const stepRun = 6.0 / numSteps;
            const stepRise = platY / numSteps;
            for (let s = 0; s < numSteps; s++) {
                const sy = (s + 1) * stepRise;
                const sz = 204.0 + s * stepRun + stepRun / 2;
                const stepMesh = new THREE.Mesh(new THREE.BoxGeometry(8.4, stepRise, stepRun * 0.96), this.obsidianMaterial);
                stepMesh.position.set(cx, sy - stepRise / 2, sz);
                stepMesh.receiveShadow = true;
                sanctum.add(stepMesh);

                const goldNosing = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.08, 0.12), this.goldMaterial);
                goldNosing.position.set(cx, sy, sz - stepRun * 0.45);
                sanctum.add(goldNosing);
            }

            [-9.2, 9.2].forEach((rx) => {
                const rampLen = Math.hypot(7.0, platY);
                const rampPitch = Math.atan2(platY, 7.0);
                const rampMesh = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.4, rampLen), this.canyonRoadMaterial);
                rampMesh.position.set(rx, platY / 2 - 0.15, 206.5);
                rampMesh.rotation.x = -rampPitch;
                rampMesh.receiveShadow = true;
                sanctum.add(rampMesh);
            });

            [-13.2, 13.2].forEach((sx, idx) => {
                const sPlinth = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.2, 2.6), this.goldMaterial);
                sPlinth.position.set(sx, 1.1, 212.0);
                sanctum.add(sPlinth);

                const statueBody = new THREE.Mesh(new THREE.BoxGeometry(1.4, 5.4, 1.2), this.silverMaterial);
                statueBody.position.set(sx, 4.9, 212.0);
                sanctum.add(statueBody);

                const statueCrown = new THREE.Mesh(new THREE.OctahedronGeometry(0.85, 0), this.goldMaterial);
                statueCrown.position.set(sx, 8.2, 212.0);
                sanctum.add(statueCrown);

                const chainPylon = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.65, 2.4, 8), this.goldMaterial);
                chainPylon.position.set(sx * 0.72, platY + 1.2, 214.5);
                sanctum.add(chainPylon);

                for (let l = 0; l < 4; l++) {
                    const link = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.06, 6, 12), this.silverMaterial);
                    link.position.set(
                        sx * 0.72 + (idx === 0 ? 1 : -1) * (0.35 + l * 0.32),
                        platY + 1.6 - l * 0.34,
                        214.5 + l * 0.15
                    );
                    link.rotation.set(0.5, l * 0.7, 0.3);
                    sanctum.add(link);
                }
            });

            const backArchLeft = new THREE.Mesh(new THREE.BoxGeometry(2.2, 14.0, 2.2), this.goldMaterial);
            backArchLeft.position.set(-4.2, platY + 7.0, 230.0);
            sanctum.add(backArchLeft);

            const backArchRight = new THREE.Mesh(new THREE.BoxGeometry(2.2, 14.0, 2.2), this.goldMaterial);
            backArchRight.position.set(4.2, platY + 7.0, 230.0);
            sanctum.add(backArchRight);

            const backArchLintel = new THREE.Mesh(new THREE.BoxGeometry(11.6, 1.6, 2.5), this.goldMaterial);
            backArchLintel.position.set(0, platY + 14.2, 230.0);
            sanctum.add(backArchLintel);

            const moonSculpture = new THREE.Mesh(new THREE.RingGeometry(2.8, 4.4, 32, 1, 0.3, Math.PI * 1.65), this.goldMaterial);
            moonSculpture.position.set(0, platY + 18.8, 229.8);
            sanctum.add(moonSculpture);

            const moonShard = new THREE.Mesh(new THREE.OctahedronGeometry(1.15, 0), this.silverMaterial);
            moonShard.position.set(3.2, platY + 20.4, 229.8);
            sanctum.add(moonShard);

            const exitFloor = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.4, 7.6), this.tileMaterials[0]);
            exitFloor.position.set(0, platY - 0.1, 233.8);
            sanctum.add(exitFloor);

            const exitPortalGlow = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 7.5), this.arcaneMaterial);
            exitPortalGlow.position.set(0, platY + 3.8, 237.2);
            sanctum.add(exitPortalGlow);

            const sanctumZenithLight = new THREE.PointLight('#ffdf9e', 16.0, 145.0, 1.15);
            sanctumZenithLight.position.set(cx, 38.0, cz);
            sanctum.add(sanctumZenithLight);

            const sealAccentLight = new THREE.PointLight('#f59e0b', 9.0, 65.0, 1.25);
            sealAccentLight.position.set(cx, 8.5, cz);
            sanctum.add(sealAccentLight);

            const platformSpotLight = new THREE.PointLight('#fbbf24', 11.5, 58.0, 1.25);
            platformSpotLight.position.set(0, platY + 14.0, 217.0);
            sanctum.add(platformSpotLight);
        }

        initLighting() {
            const hemi = new THREE.HemisphereLight('#ffedd5', '#17120e', 0.68);
            this.scene.add(hemi);

            const dirLight = new THREE.DirectionalLight('#fff1d6', 0.85);
            dirLight.position.set(12, 35, 25);
            this.scene.add(dirLight);
        }

        buildCollisionGeometry() {
            this.floorZones = [
                { priority: 2, minX: 1.0, maxX: 3.8, minZ: -38.5, maxZ: -24.0, getY: () => 3.64 },
                { priority: 4, minX: 0.9, maxX: 3.9, minZ: -24.6, maxZ: -23.5, getY: () => 3.64 },
                {
                    priority: 5, minX: 1.0, maxX: 3.8, minZ: -23.9, maxZ: -21.0,
                    getY: (x, z) => {
                        const t = Math.max(0, Math.min(1, (z - (-23.75)) / 2.45));
                        return 3.64 - t * 1.82;
                    }
                },
                { priority: 4, minX: -3.8, maxX: 3.8, minZ: -21.6, maxZ: -19.2, getY: () => 1.82 },
                {
                    priority: 5, minX: -3.8, maxX: -1.0, minZ: -19.6, maxZ: -15.8,
                    getY: (x, z) => {
                        const t = Math.max(0, Math.min(1, (z - (-19.45)) / 3.25));
                        return 1.82 - t * 1.82;
                    }
                },
                {
                    priority: 4, minX: -4.2, maxX: 4.2, minZ: 203.0, maxZ: 210.5,
                    getY: (x, z) => Math.max(0, Math.min(3.6, ((z - 204.0) / 6.0) * 3.6))
                },
                {
                    priority: 4, minX: -11.0, maxX: -7.4, minZ: 202.5, maxZ: 210.5,
                    getY: (x, z) => Math.max(0, Math.min(3.6, ((z - 203.0) / 7.0) * 3.6))
                },
                {
                    priority: 4, minX: 7.4, maxX: 11.0, minZ: 202.5, maxZ: 210.5,
                    getY: (x, z) => Math.max(0, Math.min(3.6, ((z - 203.0) / 7.0) * 3.6))
                },
                { priority: 3, minX: -12.0, maxX: 12.0, minZ: 209.8, maxZ: 230.0, getY: () => 3.6 },
                { priority: 3, minX: -3.2, maxX: 3.2, minZ: 230.0, maxZ: 237.2, getY: () => 3.6 },

                { priority: 1, minX: -5.1, maxX: 5.1, minZ: -24.3, maxZ: -12.0, getY: () => 0.0 },
                { priority: 1, minX: -2.15, maxX: 2.15, minZ: -12.0, maxZ: 12.0, getY: () => 0.0 },
                { priority: 1, minX: 2.15, maxX: 18.4, minZ: -8.2, maxZ: 6.5, getY: () => 0.0 },
                { priority: 1, minX: -14.6, maxX: -2.15, minZ: 2.55, maxZ: 6.25, getY: () => 0.0 },
                { priority: 1, minX: -30.5, maxX: -14.4, minZ: -3.4, maxZ: 12.2, getY: () => 0.0 },
                { priority: 1, minX: -2.15, maxX: 2.15, minZ: 12.0, maxZ: 26.2, getY: () => 0.0 },
                { priority: 1, minX: -28.4, maxX: 28.1, minZ: 26.2, maxZ: 30.6, getY: () => 0.0 },
                { priority: 1, minX: -40.1, maxX: -28.4, minZ: 22.8, maxZ: 34.0, getY: () => 0.0 },
                { priority: 1, minX: 23.8, maxX: 28.1, minZ: 30.6, maxZ: 41.6, getY: () => 0.0 },
                { priority: 1, minX: 7.8, maxX: 28.1, minZ: 37.3, maxZ: 41.6, getY: () => 0.0 },
                { priority: 1, minX: 7.8, maxX: 12.1, minZ: 41.6, maxZ: 46.2, getY: () => 0.0 },
                { priority: 1, minX: -20.5, maxX: 20.5, minZ: 46.0, maxZ: 82.0, getY: () => 0.0 },
                { priority: 1, minX: -2.15, maxX: 2.15, minZ: 82.0, maxZ: 106.0, getY: () => 0.0 },
                { priority: 1, minX: -5.7, maxX: 5.7, minZ: 106.0, maxZ: 118.2, getY: () => 0.0 },
                { priority: 1, minX: -3.0, maxX: 3.0, minZ: 118.0, maxZ: 120.5, getY: () => 0.0 },
                { priority: 1, minX: -50.0, maxX: 50.0, minZ: 119.5, maxZ: 233.0, getY: () => 0.0 }
            ];
        }

        evaluateWalkableHeight(x, z, currentY) {
            let bestY = null;
            let bestScore = Infinity;

            for (let i = 0; i < this.floorZones.length; i++) {
                const zDef = this.floorZones[i];
                if (x >= zDef.minX && x <= zDef.maxX && z >= zDef.minZ && z <= zDef.maxZ) {
                    const candidateY = zDef.getY(x, z);
                    const diff = Math.abs(candidateY - currentY);
                    if (diff <= 1.15) {
                        const score = diff - (zDef.priority || 1) * 0.35;
                        if (score < bestScore) {
                            bestScore = score;
                            bestY = candidateY;
                        }
                    }
                }
            }
            return bestY;
        }

        isDynamicBlocked(x, z, y = this.player.pos.y) {
            const doorMinZ = this.secretDoorZ - 1.38;
            const doorMaxZ = this.secretDoorZ + 1.38;
            if (x > 2.02 && x < 3.18 && z > doorMinZ && z < doorMaxZ) {
                return true;
            }
            if (y > 0.45 && z > -24.5 && z < -16.2) {
                if (z > -19.25 && x > -1.0 && x < 1.0) return true;
                if (z < -21.6 && x < 1.0) return true;
            }
            if (this.bossEncounterActive && z > 118.1 && z < 119.1 && Math.abs(x) < 3.4) {
                return true;
            }
            if (x < -13.9 && z > 58.6 && z < 69.4) {
                return true;
            }
            return false;
        }

        toggleSecretDoor() {
            if (this.secretDoorState === 'Closed' || this.secretDoorState === 'Closing' || this.secretDoorState === 'Obstructed') {
                this.secretDoorState = 'Opening';
            } else if (this.secretDoorState === 'Open' || this.secretDoorState === 'Opening') {
                this.secretDoorState = 'Closing';
            }
            this.updateDoorStateBadge();
        }

        isPlayerObstructingSecretDoor() {
            const px = this.player.pos.x;
            const pz = this.player.pos.z;
            return px >= 1.75 && px <= 3.65 && pz >= -2.45 && pz <= 0.75;
        }

        updateSecretDoor(dt) {
            const speed = 2.1;
            if (this.secretDoorState === 'Opening') {
                this.secretDoorZ -= speed * dt;
                if (this.secretDoorZ <= this.secretDoorOpenZ) {
                    this.secretDoorZ = this.secretDoorOpenZ;
                    this.secretDoorState = 'Open';
                }
            } else if (this.secretDoorState === 'Closing') {
                if (this.isPlayerObstructingSecretDoor()) {
                    this.secretDoorState = 'Obstructed';
                    this.showToast('DOOR OBSTRUCTED', 'Stone mechanism halted and reversing — doorway path is occupied.');
                } else {
                    this.secretDoorZ += speed * dt;
                    if (this.secretDoorZ >= this.secretDoorClosedZ) {
                        this.secretDoorZ = this.secretDoorClosedZ;
                        this.secretDoorState = 'Closed';
                    }
                }
            } else if (this.secretDoorState === 'Obstructed') {
                this.secretDoorZ -= speed * 1.15 * dt;
                if (this.secretDoorZ <= this.secretDoorOpenZ) {
                    this.secretDoorZ = this.secretDoorOpenZ;
                    this.secretDoorState = 'Open';
                }
            }

            if (this.secretDoor) {
                this.secretDoor.position.z = this.secretDoorZ;
            }
            this.updateDoorStateBadge();
        }

        updateDoorStateBadge() { /* the page's HUD badge; the game shows a notice instead */ }

        setSealState(state, silent = false) {
            this.sealState = state;
            const configs = {
                dormant:   { glow: '#d97706', sec: '#38bdf8', intensity: 0.25, speed: 0.9 },
                awakened:  { glow: '#fbbf24', sec: '#fef08a', intensity: 0.95, speed: 2.8 },
                corrupted: { glow: '#ef4444', sec: '#a855f7', intensity: 1.05, speed: 3.6 },
                restored:  { glow: '#34d399', sec: '#fde047', intensity: 0.90, speed: 1.8 }
            };
            const c = configs[state] || configs.dormant;
            const uniforms = this.artFactory.sealUniforms;
            if (uniforms) {
                uniforms.uGlowColor.value.set(c.glow);
                uniforms.uSecondaryColor.value.set(c.sec);
                uniforms.uIntensity.value = c.intensity;
                uniforms.uPulseSpeed.value = c.speed;
            }
            if (!silent) {
                this.showToast(`CELESTIAL SEAL: ${state.toUpperCase()}`, `The 48-meter Sanctum Seal channels resonate in ${state} alignment.`);
            }
        }

        toggleBossEncounter() {
            this.bossEncounterActive = !this.bossEncounterActive;
            if (this.bossEncounterActive) {
                this.bossDefeated = false;
                if (this.bossCombatBarrier) this.bossCombatBarrier.visible = true;
                this.setSealState('awakened', true);
                this.showToast(
                    'SOVEREIGN DRAGON AWAKENED',
                    'Sanctuary combat barrier engaged at the threshold. Checkpoint outside remains safe for respawn!'
                );
            } else {
                this.bossDefeated = true;
                if (this.bossCombatBarrier) this.bossCombatBarrier.visible = false;
                this.setSealState('restored', true);
                this.showToast(
                    'SANCTUM RESTORED',
                    'The Golden Dragon acknowledges your trial. The Sanctuary Barrier is lowered and the Post-Battle Exit is open.'
                );
            }
        }

        evaluateProximityInteractions() {
            const px = this.player.pos.x;
            const pz = this.player.pos.z;
            const py = this.player.pos.y;

            const candidates = [
                {
                    id: 'secret_door',
                    dist: Math.hypot(px - 2.6, pz - (-0.85)),
                    maxDist: 3.1,
                    label: this.secretDoorState === 'Open'
                        ? 'Close Concealed Stone Door'
                        : 'Open Concealed Stone Door',
                    action: () => this.toggleSecretDoor()
                },
                {
                    id: 'vault_chest',
                    dist: Math.hypot(px - 12.7, pz - (-0.85)),
                    maxDist: 3.2,
                    label: 'Inspect Sovereign Relic Chest',
                    action: () => this.showToast(
                        'SOVEREIGN RELIC DISCOVERED',
                        'Recovered: Sun-Forged Astrolabe Shard — records the pact between the Sky Architects and the Golden Dragon.'
                    )
                },
                {
                    id: 'cave_tablet',
                    dist: Math.hypot(px - (-25.8), pz - 4.4),
                    maxDist: 3.2,
                    label: 'Examine Parallel Realities Tablet',
                    action: () => this.showToast(
                        'EXPEDITION INSCRIPTION IV',
                        '"Before the Moon fractured, two mirror realms shared one sky. Only within the Golden Sanctum may their bridge be reforged."'
                    )
                },
                {
                    id: 'lunar_shrine',
                    dist: Math.hypot(px - (-36.2), pz - 28.42),
                    maxDist: 3.4,
                    label: 'Commune with Ancient Lunar Shrine',
                    action: () => this.showToast(
                        'LUNAR SHRINE BLESSING',
                        'Ancient silver light washes over you — sprint stamina and celestial sight heightened.'
                    )
                },
                {
                    id: 'checkpoint',
                    dist: Math.hypot(px - 0.0, pz - 111.0),
                    maxDist: 3.2,
                    label: 'Attune Safe Checkpoint Seal',
                    action: () => {
                        this.checkpointPos.set(0.0, 0.0, 111.0);
                        this.showToast('CHECKPOINT ATTUNED', 'Your safe return anchor is bound outside the Dragon Sanctuary gate.');
                    }
                },
                {
                    id: 'boss_trigger',
                    dist: Math.hypot(px - 0.0, pz - 152.0),
                    maxDist: 9.0,
                    label: this.bossEncounterActive ? 'Conclude Boss Encounter Test' : 'Challenge the Golden Dragon (Boss Test)',
                    action: () => this.toggleBossEncounter()
                },
                {
                    id: 'post_exit',
                    dist: py > 2.5 ? Math.hypot(px - 0.0, pz - 235.5) : 999,
                    maxDist: 3.6,
                    label: 'Ascend Post-Battle Sanctuary Exit',
                    action: () => {
                        this.showToast(
                            'FALLEN SKY — SANCTUM CONQUERED',
                            'You have traversed the entire subterranean sanctuary from the entrance to the Dragon Throne!'
                        );
                    }
                }
            ];

            let best = null;
            for (const c of candidates) {
                if (c.dist <= c.maxDist && (!best || c.dist < best.dist)) {
                    best = c;
                }
            }

            this.activeInteraction = best;
            return best;
        }

        getCurrentZoneInfo() {
            const x = this.player.pos.x;
            const z = this.player.pos.z;
            const y = this.player.pos.y;

            if (z < -24.3) return '1. Natural Cave Entrance';
            if (z < -12.0) return '2. Z-Shaped Magical Staircase';
            if (z <= 12.0) {
                if (x > 2.6) return '4A. Secret Treasure Chamber';
                if (x < -2.6) return '4B. Crystal Discovery Chamber';
                return '3. Hallway Version A';
            }
            if (z <= 31.5) {
                if (x < -28.4) return '5W. Ancient Lunar Shrine';
                return '5. T-Shaped Intersection';
            }
            if (z < 46.0) return '5E. East Transition Corridor';
            if (z <= 82.0) return '6. First Open Ceremonial Chamber';
            if (z <= 106.0) return '7. Hallway Version B';
            if (z <= 118.2) return '8–9. Boss Preparation & Sanctuary Gate';
            if (z >= 205.0 && y > 1.2) return '11. Dragon Resting Platform & Exit';
            return '10. Golden Dragon Sanctum';
        }

        showToast(title, body) {
            this.toasts.push({ title, body });
            if (this.toasts.length > 8) this.toasts.shift();
        }
    }


    const root = new THREE.Group();
    root.name = 'Golden Dragon Sanctum';
    // The page's walls and ceilings, noted as it builds them, become the invisible collision shell.
    const shellParts = [];
    class SanctumWithShell extends GoldenDragonSanctumBuilder {
        populateArchitecturalBrickWall(targetGroup, config) {
            shellParts.push({ group: targetGroup, walls: brickWallShellQuads(config) });
            return super.populateArchitecturalBrickWall(targetGroup, config);
        }
        buildArchitecturalCeiling(targetGroup, config) {
            const { minX, maxX, minZ, maxZ, heightY } = config;
            const y = heightY - 0.28; // under the gold beams and silver strips
            shellParts.push({ group: targetGroup, quads: [[[minX, y, minZ], [maxX, y, minZ], [maxX, y, maxZ], [minX, y, maxZ]]] });
            return super.buildArchitecturalCeiling(targetGroup, config);
        }
    }
    const app = new SanctumWithShell(root);
    root.updateMatrixWorld(true);
    const shellQuads = [];
    const wallSegments = []; // the same walls as blockers: { ax, az, bx, bz, minY, maxY } in the root's space
    {
        const toRoot = new THREE.Matrix4(), rootInverse = new THREE.Matrix4().copy(root.matrixWorld).invert(), v = new THREE.Vector3();
        const place = ([x, y, z]) => { v.set(x, y, z).applyMatrix4(toRoot); return [v.x, v.y, v.z]; };
        for (const part of shellParts) {
            part.group.updateWorldMatrix(true, false);
            toRoot.multiplyMatrices(rootInverse, part.group.matrixWorld);
            for (const w of part.walls || []) {
                const q = [[w.x0, w.y0, w.z0], [w.x1, w.y0, w.z1], [w.x1, w.y1, w.z1], [w.x0, w.y1, w.z0]].map(place);
                shellQuads.push(q);
                wallSegments.push({ ax: q[0][0], az: q[0][2], bx: q[1][0], bz: q[1][2], minY: Math.min(q[0][1], q[2][1]), maxY: Math.max(q[0][1], q[2][1]) });
            }
            for (const q of part.quads || []) shellQuads.push(q.map(place));
        }
        // The sanctum's oval wall (buildGoldenDragonSanctum: 70 x 60 m, the lower ring open at the gate), the resting
        // dais' sides and the two side platforms' inner faces.
        const ring = (y0, y1, gap) => {
            for (let i = 0; i < 72; i++) {
                const a0 = (i / 72) * Math.PI * 2, a1 = ((i + 1) / 72) * Math.PI * 2;
                const mid = (a0 + a1) / 2;
                if (gap && Math.abs(Math.atan2(Math.sin(mid - Math.PI), Math.cos(mid - Math.PI))) < 0.06) continue;
                const p = (a, y) => [Math.sin(a) * 69.6, y, 178 + Math.cos(a) * 59.66];
                shellQuads.push([p(a0, y0), p(a1, y0), p(a1, y1), p(a0, y1)]);
            }
        };
        ring(-0.5, 7.2, true);
        ring(7.2, 59.0, false);
        shellQuads.push([[-12, 0, 210], [-12, 0, 230], [-12, 3.6, 230], [-12, 3.6, 210]]);
        shellQuads.push([[12, 0, 210], [12, 0, 230], [12, 3.6, 230], [12, 3.6, 210]]);
        for (const sx of [-1, 1]) shellQuads.push([[sx * 51, 0, 152], [sx * 51, 0, 196], [sx * 51, 3.8, 196], [sx * 51, 3.8, 152]]);
    }

    // Animated or toggled parts stay their own meshes; everything else is merged by material.
    const keep = new Set([app.secretDoor, app.bossCombatBarrier, app.spawnMarkersGroup, ...app.magicObjects.map((o) => o.mesh)].filter(Boolean));
    const merged = mergeStaticMeshes(THREE, root, { keep });
    const lights = createRaidLightPool(THREE, root, {
        size: 10,
        flicker: new Map(app.torchLights.map((t) => [t.light, t])),
        scale: PAGE_LIGHT_SCALE,
    });

    // Blockers the page's free camera did not need (circles: x, z, r; only on the floor they stand on).
    const posts = [];
    for (let c = 0; c < 12; c++) { // the sanctum's ring of columns (buildGoldenDragonSanctum)
        const ang = (c / 12) * Math.PI * 2 + Math.PI / 12;
        const colX = Math.cos(ang) * 46.5, colZ = 178 + Math.sin(ang) * 41.5;
        if (colZ < 142.0 && Math.abs(colX) < 9.0) continue;
        if (colZ > 206.0 && Math.abs(colX) < 16.0) continue;
        posts.push({ x: colX, z: colZ, r: 1.6, minY: -1, maxY: 2 });
    }
    for (const sx of [-13.2, 13.2]) posts.push({ x: sx, z: 212.0, r: 1.6, minY: -1, maxY: 2 }); // statue plinths
    for (const sx of [-13.2 * 0.72, 13.2 * 0.72]) posts.push({ x: sx, z: 214.5, r: 0.8, minY: 2.5, maxY: 6 }); // chain pylons
    for (const ax of [-4.2, 4.2]) posts.push({ x: ax, z: 230.0, r: 1.4, minY: 2.5, maxY: 6 }); // back arch
    for (const [px, pz] of [[-15.5, 51.5], [15.5, 51.5], [-15.5, 76.5], [15.5, 76.5]]) posts.push({ x: px, z: pz, r: 1.15, minY: -1, maxY: 2 });
    posts.push({ x: -25.8, z: 4.4, r: 1.0, minY: -1, maxY: 2 }); // the expedition tablet's plinth
    posts.push({ x: -36.2, z: 28.42, r: 1.8, minY: -1, maxY: 2 }); // the lunar shrine's pedestal
    for (const bx of [-3.8, 3.8]) posts.push({ x: bx, z: 115.2, r: 1.0, minY: -1, maxY: 2 }); // checkpoint braziers
    // the secret vault: dais tiers to step up, chests on and around them
    const daisX = 3.1 + 15.6 / 2 + 1.4, vaultZ = -0.85;
    const extraZones = [
        { minX: daisX - 3.4, maxX: daisX + 3.4, minZ: vaultZ - 4.3, maxZ: vaultZ + 4.3, y: 0.26 },
        { minX: daisX - 2.6, maxX: daisX + 2.6, minZ: vaultZ - 3.4, maxZ: vaultZ + 3.4, y: 0.52 },
        { minX: daisX - 1.8, maxX: daisX + 1.8, minZ: vaultZ - 2.4, maxZ: vaultZ + 2.4, y: 0.76 },
    ];
    for (const [cx, cz, r] of [[daisX + 0.4, vaultZ, 1.1], [daisX - 0.5, vaultZ - 2.1, 0.9], [daisX - 0.5, vaultZ + 2.1, 0.9],
        [daisX + 1.1, vaultZ - 3.4, 0.85], [daisX + 1.1, vaultZ + 3.4, 0.85]]) posts.push({ x: cx, z: cz, r, minY: -1, maxY: 2 });
    for (const zOff of [-5.6, 5.6]) for (const dx of [-1.3, 1.3]) posts.push({ x: 3.1 + 7.8 + dx, z: vaultZ + zOff, r: 0.85, minY: -1, maxY: 2 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) posts.push({ x: daisX + sx * 3.8, z: vaultZ + sz * 4.6, r: 0.6, minY: -1, maxY: 7 }); // vault columns

    // The sanctum's oval wall (70 x 60 m, centre z 178): the page's floor zone is the rectangle round it.
    const insideSanctumOval = (x, z) => ((x / 68) ** 2 + ((z - 178) / 58) ** 2) <= 1;
    const zoneY = (x, z, y) => {
        let best = app.evaluateWalkableHeight(x, z, y);
        for (const s of extraZones) {
            if (x >= s.minX && x <= s.maxX && z >= s.minZ && z <= s.maxZ && Math.abs(s.y - y) <= 1.15 && (best === null || s.y > best)) best = s.y;
        }
        return best;
    };
    const groundAt = (x, z, y = 0) => {
        if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
        const feet = Number.isFinite(y) ? y : 0;
        if (z > 120.5 && z < 233.0 && feet < 1.0 && !insideSanctumOval(x, z) && !(Math.abs(x) <= 12.5 && z >= 202)) return null;
        return zoneY(x, z, feet);
    };
    // The page moves its hero by floor zones alone, and some rooms' zones touch through a wall (Hallway A and the
    // secret vault meet all along the vault's wall, not only at its door): the page's brick walls block as well, their
    // openings left open (brickWallShellQuads).
    const nearSegment = (s, x, z) => {
        const dx = s.bx - s.ax, dz = s.bz - s.az, len2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / len2));
        return Math.hypot(x - s.ax - t * dx, z - s.az - t * dz);
    };
    const blocked = (p, r = 0.62) => {
        if (app.isDynamicBlocked(p.x, p.z, p.y)) return true;
        for (const c of posts) if (p.y + 1.65 >= c.minY && p.y + 0.35 <= c.maxY && Math.hypot(p.x - c.x, p.z - c.z) < c.r + r) return true;
        for (const s of wallSegments) if (p.y + 1.65 >= s.minY && p.y + 0.35 <= s.maxY && nearSegment(s, p.x, p.z) < r) return true;
        return false;
    };
    const entry = { x: app.spawnPoint.x, y: app.spawnPoint.y + 0.05, z: app.spawnPoint.z, vy: 0, orbitYaw: Math.PI }; // facing down the cave
    const exit = { x: 0, z: 235.5, radius: 3.6, minY: 2.5 }; // "Ascend Post-Battle Sanctuary Exit"
    const canExit = (p) => p.y > exit.minY && Math.hypot(p.x - exit.x, p.z - exit.z) <= exit.radius;
    // E beside the glowing portal on the dragon's platform leaves too (owner 2026-12-06: exits must let you out)
    const nearExit = (p) => p.y > exit.minY - 0.5 && Math.hypot(p.x - exit.x, p.z - exit.z) <= exit.radius + 2.5;

    // E: the page's nearest interaction (secret door, relic chest, tablet, shrine, checkpoint, boss test); its toast.
    function interact(p) {
        app.player.pos.set(p.x, p.y, p.z);
        const best = app.evaluateProximityInteractions();
        if (!best || best.id === 'post_exit') return null;
        const before = app.toasts.length;
        best.action();
        const toast = app.toasts.length > before ? app.toasts[app.toasts.length - 1] : null;
        if (best.id === 'secret_door') return { kind: 'door', message: app.secretDoorState === 'Opening' ? 'The concealed stone door grinds open.' : 'The concealed stone door slides shut.' };
        return { kind: best.id, message: toast ? `${toast.title} — ${toast.body}` : best.label };
    }
    function nearestUse(p) {
        app.player.pos.set(p.x, p.y, p.z);
        const best = app.evaluateProximityInteractions();
        return best && best.id !== 'post_exit' ? best.label : null;
    }

    const shell = createRaidCollisionShell(THREE, {
        floors: [...app.floorZones, ...extraZones.map((z) => ({ ...z, getY: () => z.y }))],
        quads: shellQuads,
    });
    root.add(shell.ground, shell.roof);

    scene.add(root);
    root.updateMatrixWorld(true);
    let elapsed = 0, disposed = false;
    function update(dt, playerPosition) {
        if (disposed) return;
        dt = Math.min(0.05, Math.max(0, dt || 0));
        elapsed += dt;
        if (playerPosition) app.player.pos.set(playerPosition.x, playerPosition.y, playerPosition.z);
        app.artFactory.updateSeal(elapsed);
        for (const obj of app.magicObjects) {
            obj.mesh.position.y = obj.baseY + Math.sin(elapsed * obj.speed + obj.phase) * obj.amp;
            if (obj.rotSpeed) obj.mesh.rotation.y += obj.rotSpeed * dt;
        }
        app.updateSecretDoor(dt);
        lights.update(elapsed, app.player.pos);
    }
    function dispose() {
        if (disposed) return;
        disposed = true;
        scene.remove(root);
        const geometries = new Set(), materials = new Set(), textures = new Set();
        root.traverse((o) => {
            if (o.geometry) geometries.add(o.geometry);
            for (const m of [o.material].flat()) {
                if (!m) continue;
                materials.add(m);
                for (const v of Object.values(m)) if (v?.isTexture) textures.add(v);
            }
        });
        for (const t of textures) t.dispose();
        for (const m of materials) m.dispose();
        for (const g of geometries) g.dispose();
        lights.dispose();
        shell.dispose();
        root.clear();
    }
    return {
        root, entry, exit, groundAt, blocked, canExit, nearExit, interact, nearestUse, update, dispose,
        inside: (x, z) => groundAt(x, z, 0) !== null || groundAt(x, z, 3.6) !== null,
        zoneName: (x, z, y) => { app.player.pos.set(x, y ?? 0, z); return app.getCurrentZoneInfo(); },
        ground: shell.ground, roof: shell.roof, water: null, waterLevel: null,
        look: { background: 0x090706, fog: { color: 0x090706, density: 0.0085 } },
        stats: { mergedMeshes: merged.meshes, mergedFrom: merged.from, lights: lights.count, posts: posts.length, walls: wallSegments.length, shellTriangles: shell.triangles },
        app,
    };
}
