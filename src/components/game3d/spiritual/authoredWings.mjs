// Direct extraction from owner-supplied wings.html. Geometry, GLSL, colors,
// particle counts and animation equations retained; no showcase renderer or UI.
import * as THREE from 'three';
import {bindAuthoredShaderSpace,disposeAuthoredObjects} from './authoredShaderSpace.mjs';
import {installWingShaderVisibility,WING_CAMERA_FADE} from './wingCameraFade.mjs';
export function createAuthoredWings({progress=200,prismIndex=0} = {}) {
        const scene = new THREE.Group();
        let wingsRoot, leftWingGroup, rightWingGroup, fallingFeathersGroup, dustPoints;
        let wingBackGlowMesh, centerCoreMesh;
        let featherMat, fallingFeatherMat, spineBrushMat, topOutlineMat, armorMat, auraGlowMat, coreSparkMat;
        let keyLight, rimLight, corePointLight;

        const wingFeathers = [];     // All attached 3D hawk feather meshes with per-feather growth thresholds
        const fallingFeathers = [];  // 65 individual 3D falling abstract energy feathers
        const wingArmorPieces = [];  // Articulated spiritual armor plates attached directly to wing segments
        const wingOuterAssemblies = []; // Outer manus joint assemblies for realistic wrist/tip folding during flaps

        const COLOR_PRISMS = [
            {
                id: 'celestial_gold',
                name: 'Celestial Gold',
                subtitle: 'Divine Sun',
                swatch: 'linear-gradient(135deg, #fff3c4 0%, #f5b942 55%, #8c5811 100%)',
                glow: 'rgba(245, 195, 85, 0.85)',
                primary: new THREE.Color(1.0, 0.85, 0.44),
                secondary: new THREE.Color(0.58, 0.84, 1.0),
                inkDark: new THREE.Color(0.03, 0.035, 0.05),
                inkMid: new THREE.Color(0.15, 0.17, 0.22),
                armorBase: new THREE.Color(0.14, 0.13, 0.16),
                armorRim: new THREE.Color(1.0, 0.88, 0.56),
                lightHex: 0xffd275,
                rimHex: 0x8ec5ff,
                iridescent: 0.0
            },
            {
                id: 'radiant_amethyst',
                name: 'Radiant Amethyst',
                subtitle: 'Void Astral',
                swatch: 'linear-gradient(135deg, #f3c6ff 0%, #b84dff 55%, #3b0d75 100%)',
                glow: 'rgba(195, 95, 255, 0.88)',
                primary: new THREE.Color(0.85, 0.44, 1.0),
                secondary: new THREE.Color(1.0, 0.34, 0.78),
                inkDark: new THREE.Color(0.045, 0.02, 0.075),
                inkMid: new THREE.Color(0.20, 0.11, 0.30),
                armorBase: new THREE.Color(0.14, 0.08, 0.22),
                armorRim: new THREE.Color(0.92, 0.62, 1.0),
                lightHex: 0xd67aff,
                rimHex: 0xff66c4,
                iridescent: 0.0
            },
            {
                id: 'emerald_jade',
                name: 'Emerald Jade',
                subtitle: 'Spirit Verdant',
                swatch: 'linear-gradient(135deg, #c2ffea 0%, #1fd68a 55%, #084c36 100%)',
                glow: 'rgba(45, 225, 150, 0.85)',
                primary: new THREE.Color(0.22, 0.96, 0.64),
                secondary: new THREE.Color(0.55, 1.0, 0.92),
                inkDark: new THREE.Color(0.02, 0.055, 0.045),
                inkMid: new THREE.Color(0.09, 0.22, 0.18),
                armorBase: new THREE.Color(0.07, 0.18, 0.15),
                armorRim: new THREE.Color(0.58, 1.0, 0.82),
                lightHex: 0x3ef5a8,
                rimHex: 0x8cfcf0,
                iridescent: 0.0
            },
            {
                id: 'solar_crimson',
                name: 'Solar Crimson',
                subtitle: 'Blood Moon Wrath',
                swatch: 'linear-gradient(135deg, #ffd1b8 0%, #ff3b30 55%, #5e0808 100%)',
                glow: 'rgba(255, 70, 55, 0.88)',
                primary: new THREE.Color(1.0, 0.30, 0.22),
                secondary: new THREE.Color(1.0, 0.74, 0.28),
                inkDark: new THREE.Color(0.06, 0.02, 0.02),
                inkMid: new THREE.Color(0.24, 0.09, 0.09),
                armorBase: new THREE.Color(0.18, 0.07, 0.07),
                armorRim: new THREE.Color(1.0, 0.56, 0.36),
                lightHex: 0xff5242,
                rimHex: 0xffb84d,
                iridescent: 0.0
            },
            {
                id: 'abyssal_cyan',
                name: 'Abyssal Cyan',
                subtitle: 'Tempest Frostfire',
                swatch: 'linear-gradient(135deg, #d4f8ff 0%, #00c8ff 55%, #073863 100%)',
                glow: 'rgba(30, 210, 255, 0.88)',
                primary: new THREE.Color(0.22, 0.88, 1.0),
                secondary: new THREE.Color(0.45, 0.56, 1.0),
                inkDark: new THREE.Color(0.02, 0.045, 0.07),
                inkMid: new THREE.Color(0.09, 0.19, 0.28),
                armorBase: new THREE.Color(0.07, 0.14, 0.22),
                armorRim: new THREE.Color(0.65, 0.96, 1.0),
                lightHex: 0x42e0ff,
                rimHex: 0x6b8cff,
                iridescent: 0.0
            },
            {
                id: 'rose_seraphic',
                name: 'Seraphic Rose',
                subtitle: 'Radiant Blossom',
                swatch: 'linear-gradient(135deg, #ffe3f1 0%, #ff6eb4 55%, #6e1443 100%)',
                glow: 'rgba(255, 115, 185, 0.88)',
                primary: new THREE.Color(1.0, 0.48, 0.76),
                secondary: new THREE.Color(1.0, 0.86, 0.68),
                inkDark: new THREE.Color(0.06, 0.025, 0.045),
                inkMid: new THREE.Color(0.24, 0.11, 0.18),
                armorBase: new THREE.Color(0.18, 0.09, 0.14),
                armorRim: new THREE.Color(1.0, 0.78, 0.88),
                lightHex: 0xff7ac2,
                rimHex: 0xffd9a8,
                iridescent: 0.0
            },
            {
                id: 'master_prism',
                name: 'SMITE Master Prism',
                subtitle: 'Iridescent Mythic',
                swatch: 'conic-gradient(from 45deg, #ff5964, #ffca3a, #8ac926, #1982c4, #b5179e, #ff5964)',
                glow: 'rgba(255, 255, 255, 0.9)',
                primary: new THREE.Color(1.0, 0.85, 0.55),
                secondary: new THREE.Color(0.45, 0.9, 1.0),
                inkDark: new THREE.Color(0.035, 0.035, 0.055),
                inkMid: new THREE.Color(0.16, 0.16, 0.24),
                armorBase: new THREE.Color(0.12, 0.12, 0.18),
                armorRim: new THREE.Color(1.0, 0.95, 1.0),
                lightHex: 0xfff0d4,
                rimHex: 0x99e6ff,
                iridescent: 1.0
            }
        ];

        const STAGE_METADATA = [
            { pct: 0,   title: '0% · Dormant Skeletal Trace',       plumes: '0 Plumes · Ember & Tendon' },
            { pct: 25,  title: '25% · Forearm Coverts Unfurl',      plumes: '36 Inner Coverts · Light Drift' },
            { pct: 50,  title: '50% · Secondaries & Alula',         plumes: '66 Mid-Airfoil Plumes' },
            { pct: 75,  title: '75% · Swept Hawk Primaries',        plumes: '86 Raptor Flight Plumes' },
            { pct: 100, title: '100% · Seraphic Hawk Manifest',     plumes: '86 Full Plumes + Top Outline' },
            { pct: 125, title: '125% · Thickened Astral Plumage',   plumes: '102 Dense Plumes + Pauldrons' },
            { pct: 150, title: '150% · Spiritual Wing Vambraces',   plumes: '110 Heavy Plumes + Forearm Armor' },
            { pct: 175, title: '175% · Celestial Pinion Blades',    plumes: '118 Thick Plumes + Carpal Blades' },
            { pct: 200, title: '200% · Transcendent Seraphic Sovereign', plumes: '118 Max-Volume Plumes + Full Armor' }
        ];

        const FLIGHT_MODES = {
            glide: { label: 'Soaring Thermal Glide', freq: 1.35, ampY: 0.05, ampZ: 0.04, wristBend: 0.04, liftAmp: 0.16, tiltX: 0.06 },
            slow:  { label: 'Majestic Eagle Beat (Slow)', freq: 2.35, ampY: 0.34, ampZ: 0.28, wristBend: 0.32, liftAmp: 0.32, tiltX: 0.16 },
            fast:  { label: 'Ascending Falcon Stroke (Fast)', freq: 4.85, ampY: 0.48, ampZ: 0.42, wristBend: 0.46, liftAmp: 0.44, tiltX: 0.24 },
            hyper: { label: 'Seraphic Tempest Hover (Very Fast)', freq: 9.40, ampY: 0.56, ampZ: 0.50, wristBend: 0.58, liftAmp: 0.52, tiltX: 0.30 }
        };

        const state = {
            progress: 200,
            targetProgress: 200,
            autoEvolve: false,
            flightMode: 'glide',
            activePrismIndex: 0,
            powerIntensity: 1.30,
            inkTurbulence: 1.15,
            fallSpeed: 1.20,
            surgePulse: 0.0,
            rotX: 0.08,
            rotY: 0.0,
            targetRotX: 0.08,
            targetRotY: 0.0,
            zoom: 14.8,
            targetZoom: 14.8,
            isDragging: false,
            lastX: 0,
            lastY: 0,
            mouseNDC: new THREE.Vector2(0, 0)
        };

        function smoothstep(edge0, edge1, x) {
            const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
            return t * t * (3 - 2 * t);
        }

        const sharedGLSL = `
            float hash(vec3 p) {
                p = fract(p * 0.3183099 + 0.1);
                p *= 17.0;
                return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
            }
            float noise3D(vec3 x) {
                vec3 i = floor(x);
                vec3 f = fract(x);
                f = f * f * (3.0 - 2.0 * f);
                return mix(
                    mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
                        mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
                    mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
                        mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
                    f.z
                );
            }
            float fbm(vec3 p) {
                float v = 0.0;
                float a = 0.5;
                for (int i = 0; i < 4; i++) {
                    v += a * noise3D(p);
                    p = p * 2.04 + vec3(0.31, 0.17, 0.53);
                    a *= 0.5;
                }
                return v;
            }
            vec3 spectralPrism(float t) {
                return 0.54 + 0.46 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67)));
            }
        `;

        /**
         * Custom Sculpted 3D Asymmetrical Hawk / Raptor Feather Geometry
         * Base is at (0, 0, 0) and tip extends to (0, 1, 0).
         * Features narrow leading vane (u < 0.5), wider trailing vane (u > 0.5),
         * natural downward camber/arch, and optional outer-primary emargination notch
         * characteristic of soaring hawks and eagles.
         */
        function createHawkFeatherGeometry(segmentsY = 26, segmentsX = 10, emargination = 0.0) {
            const geom = new THREE.BufferGeometry();
            const positions = [];
            const uvs = [];
            const indices = [];

            for (let iy = 0; iy <= segmentsY; iy++) {
                const v = iy / segmentsY; // 0 = quill base, 1 = tapered feather tip
                const baseTaper = smoothstep(0.0, 0.11, v);
                const tipTaper = Math.pow(1.0 - v, 0.56);
                // Architectural stepped emargination notches along outer vane
                const notchStep = emargination > 0.01
                    ? (1.0 - emargination * (0.24 * smoothstep(0.50, 0.58, v) + 0.18 * smoothstep(0.74, 0.80, v)))
                    : 1.0;
                // Subtle rhythmic scalloped architectural edge flare
                const architecturalFlare = 1.0 + 0.16 * Math.sin(v * Math.PI * 1.6) + 0.06 * Math.sin(v * Math.PI * 5.0);
                const halfWidth = 0.5 * baseTaper * tipTaper * notchStep * architecturalFlare;

                // S-curve architectural scimitar sweep toward the tip
                const sweepX = Math.pow(v, 1.75) * 0.18 - Math.sin(v * Math.PI) * 0.04;
                // Concave airfoil camber + crisp upward tip flick
                const camberZ = Math.sin(v * Math.PI) * 0.15 - Math.pow(v, 2.5) * 0.05;

                for (let ix = 0; ix <= segmentsX; ix++) {
                    const u = ix / segmentsX; // 0 = leading edge, 0.5 = central rachis, 1 = trailing edge
                    const signedU = (u - 0.5) * 2.0; // -1 to +1
                    const vaneBias = signedU < 0 ? 0.68 : 1.32;
                    const x = signedU * halfWidth * vaneBias + sweepX;
                    const y = v;
                    // Sharp architectural diamond bevel along central spine + faceted ridge fold
                    const absU = Math.abs(signedU);
                    const spineRidge = Math.pow(1.0 - absU, 1.5) * 0.075 * (1.0 - v * 0.45);
                    const facetStep = (absU > 0.45 && absU < 0.72) ? 0.022 * Math.sin(v * Math.PI) : 0.0;
                    const cupZ = (1.0 - signedU * signedU) * 0.04 * Math.sin(v * Math.PI);
                    const z = camberZ + spineRidge + facetStep + cupZ;

                    positions.push(x, y, z);
                    uvs.push(u, v);
                }
            }

            const rowStride = segmentsX + 1;
            for (let iy = 0; iy < segmentsY; iy++) {
                for (let ix = 0; ix < segmentsX; ix++) {
                    const a = iy * rowStride + ix;
                    const b = a + 1;
                    const c = a + rowStride;
                    const d = c + 1;
                    indices.push(a, c, b);
                    indices.push(b, c, d);
                }
            }

            geom.setIndex(indices);
            geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
            geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
            geom.computeVertexNormals();
            return geom;
        }

        function createMaterials() {
            // 1. Abstract Sumi-e & Pure Energy Hawk Feather Shader
            featherMat = new THREE.ShaderMaterial({
                transparent: true,
                depthWrite: false,
                side: THREE.DoubleSide,
                blending: THREE.NormalBlending,
                uniforms: {
                    uTime: { value: 0 },
                    uProgress: { value: 1.0 },
                    uPower: { value: state.powerIntensity },
                    uTurbulence: { value: state.inkTurbulence },
                    uSurge: { value: 0 },
                    uPrimaryColor: { value: COLOR_PRISMS[0].primary.clone() },
                    uSecondaryColor: { value: COLOR_PRISMS[0].secondary.clone() },
                    uInkDark: { value: COLOR_PRISMS[0].inkDark.clone() },
                    uInkMid: { value: COLOR_PRISMS[0].inkMid.clone() },
                    uIridescent: { value: 0.0 },
                    uLightDir: { value: new THREE.Vector3(0.5, 0.8, 0.7).normalize() }
                },
                vertexShader: `
                    ${sharedGLSL}
                    uniform float uTime;
                    uniform float uPower;
                    uniform float uSurge;
                    uniform float uFlapSpeed;
                    varying vec2 vUv;
                    varying vec3 vNormalW;
                    varying vec3 vPosW;

                    void main() {
                        vUv = uv;
                        vec4 worldPos = modelMatrix * vec4(position, 1.0);
                        // Kinetic aerodynamic energy ripple from quill root to tip amplified by flapping velocity
                        float waveSpeed = 3.4 + uFlapSpeed * 1.4;
                        float flutter = sin(uv.y * 6.0 - uTime * waveSpeed + abs(worldPos.x) * 0.85) * uv.y * (0.065 + uFlapSpeed * 0.028) * uPower;
                        float surgeRipple = sin(uv.y * 9.0 - uTime * 9.5) * uv.y * uSurge * 0.15;
                        worldPos.z += flutter + surgeRipple;

                        vPosW = worldPos.xyz;
                        vNormalW = normalize(mat3(modelMatrix) * normal);
                        gl_Position = projectionMatrix * viewMatrix * worldPos;
                    }
                `,
                fragmentShader: `
                    ${sharedGLSL}
                    uniform float uTime;
                    uniform float uProgress;
                    uniform float uPower;
                    uniform float uTurbulence;
                    uniform float uSurge;
                    uniform vec3 uPrimaryColor;
                    uniform vec3 uSecondaryColor;
                    uniform vec3 uInkDark;
                    uniform vec3 uInkMid;
                    uniform float uIridescent;
                    uniform vec3 uLightDir;

                    varying vec2 vUv;
                    varying vec3 vNormalW;
                    varying vec3 vPosW;

                    void main() {
                        float u = vUv.x;
                        float v = vUv.y;
                        float distFromSpine = abs(u - 0.5) * 2.0; // 0 at central rachis, 1 at outer vane edge
                        float overcharge = max(0.0, uProgress - 1.0); // 0.0 -> 1.0 across 100% -> 200%

                        // 1. Incandescent Central Energy Rachis (Thickens & intensifies above 100%)
                        float spineSharpness = mix(14.5, 9.2, overcharge);
                        float spineCore = exp(-distFromSpine * spineSharpness) * (1.0 - smoothstep(0.86, 1.0, v));

                        // 2. Crisp ~32-degree Raptor Barbules & Sumi-e Dry-Brush ("Hihaku") Streaks
                        float barbAngleCoord = (v - distFromSpine * 0.46) * 40.0;
                        float turb = fbm(vec3(u * 10.0, v * 13.0 - uTime * 0.4, uTime * 0.25)) * uTurbulence;
                        float barbs = noise3D(vec3(distFromSpine * 8.5, barbAngleCoord + turb * 3.0, uTime * 0.22));

                        // Architectural chevron filigree bands & calligraphic geometric contour ribs
                        float chevronCoord = fract((v * 5.5 - distFromSpine * 0.65));
                        float chevronLine = smoothstep(0.09, 0.015, abs(chevronCoord - 0.5)) * (1.0 - smoothstep(0.75, 0.98, distFromSpine));
                        float innerContour = smoothstep(0.05, 0.01, abs(distFromSpine - 0.62)) * smoothstep(0.15, 0.85, v);

                        // Occasional natural raptor vane notch/split (richer, denser vane above 100%)
                        float notchWave = noise3D(vec3(v * 15.0, sign(u - 0.5) * 3.2, 1.9));
                        float vaneSplit = smoothstep(0.16 - overcharge * 0.08, 0.40, notchWave + (1.0 - distFromSpine) * 0.68);

                        // Dry-brush flying-white dissolution toward vane edges & tips
                        float edgeTaper = (1.0 - smoothstep(0.64 + overcharge * 0.12, 1.0, distFromSpine)) * (1.0 - smoothstep(0.76, 1.0, v));
                        float baseFade = smoothstep(0.0, 0.07, v);
                        float brushMask = smoothstep(0.20 - edgeTaper * 0.16 - overcharge * 0.08, 0.72, barbs + edgeTaper * 0.34);

                        // 3. Flowing Divine Energy Waves pulsing outward along the feather barbs
                        float energyStream = abs(fbm(vec3(distFromSpine * 8.5 - uTime * 1.5, barbAngleCoord * 0.36 - uTime * 1.8, uTime * 0.75)) - 0.5);
                        float energyVeins = smoothstep(0.085 + overcharge * 0.035, 0.007, energyStream) * uPower * (0.50 + uProgress * 0.55);
                        float tipAura = smoothstep(0.42 - overcharge * 0.14, 1.0, v) * smoothstep(0.30, 0.96, distFromSpine) * (0.72 + overcharge * 0.35);
                        float filigreeGlow = (chevronLine * 0.65 + innerContour * 0.85) * (0.45 + 0.55 * uProgress) * uPower;

                        // Dynamic Prism Colors
                        vec3 primCol = mix(uPrimaryColor, spectralPrism(v * 1.4 + vPosW.x * 0.12 - uTime * 0.25), uIridescent);
                        vec3 secCol  = mix(uSecondaryColor, spectralPrism(v * 1.4 + 0.38 - uTime * 0.25), uIridescent);

                        vec3 N = normalize(vNormalW);
                        vec3 V = normalize(cameraPosition - vPosW);
                        float diff = max(abs(dot(N, uLightDir)), 0.28);
                        float fresnel = pow(1.0 - abs(dot(N, V)), 1.95);
                        float vaneRim = smoothstep(0.66, 0.98, distFromSpine) * (1.0 - v * 0.35);

                        vec3 inkColor = mix(uInkDark, uInkMid, barbs * diff);
                        vec3 energyColor = mix(primCol, secCol, distFromSpine * 0.62 + 0.2 * sin(v * 8.5 - uTime * 3.2));
                        vec3 glowBoost = energyColor * (1.42 * uPower + overcharge * 0.55 + uSurge * 1.7);

                        vec3 finalColor = inkColor * (1.0 - tipAura * 0.72)
                                        + spineCore * glowBoost * 1.65
                                        + (energyVeins + filigreeGlow) * glowBoost
                                        + tipAura * energyColor * (1.05 * uPower)
                                        + (fresnel * 0.82 + vaneRim * (0.58 + overcharge * 0.35)) * mix(secCol, primCol, 0.5) * uPower;

                        float inkAlpha = brushMask * vaneSplit * baseFade * (0.38 + 0.62 * edgeTaper + overcharge * 0.16);
                        float energyAlpha = (spineCore * 0.96 + energyVeins * 0.62 + filigreeGlow * 0.55 + tipAura * 0.62 + vaneRim * 0.36) * baseFade;
                        float finalAlpha = clamp(max(inkAlpha, energyAlpha), 0.0, 0.98);

                        if (finalAlpha < 0.015) discard;
                        gl_FragColor = vec4(finalColor, finalAlpha);
                    }
                `
            });
            featherMat.uniforms.uFlapSpeed = { value: 0.0 };

            // 2. Falling Abstract Energy Feathers Shader
            fallingFeatherMat = featherMat.clone();
            fallingFeatherMat.uniforms = THREE.UniformsUtils.clone(featherMat.uniforms);

            // 3. Calligraphic Wing Spine Brush Arc Material
            spineBrushMat = new THREE.ShaderMaterial({
                transparent: true,
                depthWrite: false,
                side: THREE.DoubleSide,
                uniforms: {
                    uTime: { value: 0 },
                    uOpacity: { value: 1.0 },
                    uPower: { value: state.powerIntensity },
                    uTurbulence: { value: state.inkTurbulence },
                    uPrimaryColor: { value: COLOR_PRISMS[0].primary.clone() },
                    uSecondaryColor: { value: COLOR_PRISMS[0].secondary.clone() },
                    uInkDark: { value: COLOR_PRISMS[0].inkDark.clone() },
                    uIridescent: { value: 0.0 }
                },
                vertexShader: `
                    varying vec2 vUv;
                    void main() {
                        vUv = uv;
                        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                    }
                `,
                fragmentShader: `
                    ${sharedGLSL}
                    uniform float uTime;
                    uniform float uOpacity;
                    uniform float uPower;
                    uniform float uTurbulence;
                    uniform vec3 uPrimaryColor;
                    uniform vec3 uSecondaryColor;
                    uniform vec3 uInkDark;
                    uniform float uIridescent;
                    varying vec2 vUv;
                    void main() {
                        if (uOpacity <= 0.005) discard;
                        float bristles = noise3D(vec3(vUv.x * 16.0 - uTime * 1.2, vUv.y * 28.0, uTime * 0.3));
                        float edge = sin(vUv.y * 3.14159265);
                        float taper = smoothstep(0.0, 0.12, vUv.x) * (1.0 - smoothstep(0.75, 1.0, vUv.x));
                        float core = pow(edge, 2.2) * taper;

                        vec3 prim = mix(uPrimaryColor, spectralPrism(vUv.x * 1.5 - uTime * 0.25), uIridescent);
                        vec3 col = mix(uInkDark, prim * 1.5 * uPower, smoothstep(0.35, 0.85, bristles + core * 0.4));
                        float alpha = clamp(core * (0.55 + bristles * 0.65) * uOpacity, 0.0, 0.95);
                        if (alpha < 0.01) discard;
                        gl_FragColor = vec4(col, alpha);
                    }
                `
            });

            // 3B. Sculpted Top Leading-Edge Outline Blade Shader (Sharp Sumi-e Ink & Luminous Gold Trim)
            topOutlineMat = new THREE.ShaderMaterial({
                transparent: true,
                depthWrite: false,
                side: THREE.DoubleSide,
                uniforms: {
                    uTime: { value: 0 },
                    uOpacity: { value: 1.0 },
                    uProgress: { value: 2.0 },
                    uPower: { value: state.powerIntensity },
                    uPrimaryColor: { value: COLOR_PRISMS[0].primary.clone() },
                    uSecondaryColor: { value: COLOR_PRISMS[0].secondary.clone() },
                    uInkDark: { value: COLOR_PRISMS[0].inkDark.clone() },
                    uIridescent: { value: 0.0 }
                },
                vertexShader: `
                    varying vec2 vUv;
                    varying vec3 vNormalW;
                    varying vec3 vPosW;
                    void main() {
                        vUv = uv;
                        vec4 worldPos = modelMatrix * vec4(position, 1.0);
                        vPosW = worldPos.xyz;
                        vNormalW = normalize(mat3(modelMatrix) * normal);
                        gl_Position = projectionMatrix * viewMatrix * worldPos;
                    }
                `,
                fragmentShader: `
                    ${sharedGLSL}
                    uniform float uTime;
                    uniform float uOpacity;
                    uniform float uProgress;
                    uniform float uPower;
                    uniform vec3 uPrimaryColor;
                    uniform vec3 uSecondaryColor;
                    uniform vec3 uInkDark;
                    uniform float uIridescent;
                    varying vec2 vUv;
                    varying vec3 vNormalW;
                    varying vec3 vPosW;
                    void main() {
                        if (uOpacity <= 0.005) discard;
                        float overcharge = max(0.0, uProgress - 1.0);
                        // Upper edge (vUv.y near 1) is razor-bright celestial outline; lower band is deep Sumi-e ink shadow
                        float upperRim = smoothstep(0.55, 0.96, vUv.y);
                        float lowerInk = smoothstep(0.02, 0.45, vUv.y) * (1.0 - smoothstep(0.55, 0.85, vUv.y));
                        float tipTaper = smoothstep(0.0, 0.06, vUv.x) * (1.0 - smoothstep(0.88, 1.0, vUv.x));
                        float pulse = 0.82 + 0.18 * sin(vUv.x * 24.0 - uTime * 4.5);

                        vec3 prim = mix(uPrimaryColor, spectralPrism(vUv.x * 1.4 - uTime * 0.25), uIridescent);
                        vec3 sec = mix(uSecondaryColor, spectralPrism(vUv.x * 1.4 + 0.4 - uTime * 0.25), uIridescent);
                        vec3 rimGlow = mix(prim, sec, 0.35) * (1.65 + overcharge * 0.75) * uPower * pulse;

                        vec3 col = mix(uInkDark, rimGlow, upperRim);
                        float alpha = clamp((upperRim * 0.98 + lowerInk * 0.85) * tipTaper * uOpacity, 0.0, 0.98);
                        if (alpha < 0.01) discard;
                        gl_FragColor = vec4(col, alpha);
                    }
                `
            });

            // 4. Spiritual Aura Wing Armor Shader (Manifests 75% -> 200%)
            armorMat = new THREE.ShaderMaterial({
                transparent: true,
                depthWrite: false,
                side: THREE.DoubleSide,
                uniforms: {
                    uTime: { value: 0 },
                    uArmorAlpha: { value: 1.0 },
                    uProgress: { value: 2.0 },
                    uPower: { value: state.powerIntensity },
                    uSurge: { value: 0 },
                    uArmorBase: { value: COLOR_PRISMS[0].armorBase.clone() },
                    uArmorRim: { value: COLOR_PRISMS[0].armorRim.clone() },
                    uPrimaryColor: { value: COLOR_PRISMS[0].primary.clone() },
                    uIridescent: { value: 0.0 },
                    uLightDir: { value: new THREE.Vector3(0.6, 0.85, 0.7).normalize() }
                },
                vertexShader: `
                    varying vec3 vNormalW;
                    varying vec3 vPosW;
                    varying vec3 vLocalPos;
                    void main() {
                        vLocalPos = position;
                        vec4 worldPos = modelMatrix * vec4(position, 1.0);
                        vPosW = worldPos.xyz;
                        vNormalW = normalize(mat3(modelMatrix) * normal);
                        gl_Position = projectionMatrix * viewMatrix * worldPos;
                    }
                `,
                fragmentShader: `
                    ${sharedGLSL}
                    uniform float uTime;
                    uniform float uArmorAlpha;
                    uniform float uProgress;
                    uniform float uPower;
                    uniform float uSurge;
                    uniform vec3 uArmorBase;
                    uniform vec3 uArmorRim;
                    uniform vec3 uPrimaryColor;
                    uniform float uIridescent;
                    uniform vec3 uLightDir;
                    varying vec3 vNormalW;
                    varying vec3 vPosW;
                    varying vec3 vLocalPos;
                    void main() {
                        if (uArmorAlpha <= 0.005) discard;
                        float overcharge = max(0.0, uProgress - 1.0);
                        vec3 N = normalize(vNormalW);
                        vec3 V = normalize(cameraPosition - vPosW);
                        float fresnel = pow(1.0 - abs(dot(N, V)), 1.85);
                        float diff = max(dot(N, uLightDir), 0.0) * 0.7 + 0.3;
                        float filigree = smoothstep(0.92 - overcharge * 0.05, 0.995, abs(sin(vLocalPos.y * 12.0 + vLocalPos.x * 7.0 - uTime * 2.0))) * uPower;

                        vec3 rimCol = mix(uArmorRim, spectralPrism(vLocalPos.y * 0.3 - uTime * 0.25), uIridescent);
                        vec3 primCol = mix(uPrimaryColor, spectralPrism(vLocalPos.x * 0.3 - uTime * 0.25), uIridescent);

                        vec3 col = uArmorBase * diff + rimCol * (fresnel * (1.45 + overcharge * 0.65) + uSurge * 0.8) + primCol * filigree * (1.35 + overcharge * 0.6);
                        float alpha = clamp((0.42 + fresnel * 0.56 + filigree * 0.32) * uArmorAlpha, 0.0, 0.96);
                        gl_FragColor = vec4(col, alpha);
                    }
                `
            });

            // 5. Volumetric Wing Aura Backdrop Glow
            auraGlowMat = new THREE.ShaderMaterial({
                transparent: true,
                depthWrite: false,
                blending: THREE.AdditiveBlending,
                side: THREE.DoubleSide,
                uniforms: {
                    uTime: { value: 0 },
                    uProgress: { value: 1.0 },
                    uPower: { value: state.powerIntensity },
                    uSurge: { value: 0 },
                    uPrimaryColor: { value: COLOR_PRISMS[0].primary.clone() },
                    uSecondaryColor: { value: COLOR_PRISMS[0].secondary.clone() },
                    uIridescent: { value: 0.0 }
                },
                vertexShader: `
                    varying vec2 vUv;
                    void main() {
                        vUv = uv * 2.0 - 1.0;
                        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                    }
                `,
                fragmentShader: `
                    ${sharedGLSL}
                    uniform float uTime;
                    uniform float uProgress;
                    uniform float uPower;
                    uniform float uSurge;
                    uniform vec3 uPrimaryColor;
                    uniform vec3 uSecondaryColor;
                    uniform float uIridescent;
                    varying vec2 vUv;
                    void main() {
                        vec2 p = vec2(abs(vUv.x) - 0.38, vUv.y - 0.08);
                        p.y *= 1.35;
                        float d = length(p);
                        float turb = fbm(vec3(vUv * 3.5, uTime * 0.35));
                        float glow = exp(-d * (4.2 - min(1.0, uProgress * 0.45))) * (0.55 + 0.45 * turb) * smoothstep(1.0, 0.45, length(vUv));
                        glow *= (0.12 + uProgress * 0.42) * uPower + uSurge * 0.35;

                        vec3 pCol = mix(uPrimaryColor, spectralPrism(vUv.x + uTime * 0.15), uIridescent);
                        vec3 sCol = mix(uSecondaryColor, spectralPrism(vUv.x + 0.4 + uTime * 0.15), uIridescent);
                        vec3 col = mix(sCol, pCol, 0.6 + 0.4 * turb);
                        gl_FragColor = vec4(col * glow, clamp(glow, 0.0, 0.82));
                    }
                `
            });

            // 6. Central Dormant Ember Spark (0% - 25%)
            coreSparkMat = new THREE.ShaderMaterial({
                transparent: true,
                depthWrite: false,
                blending: THREE.AdditiveBlending,
                uniforms: {
                    uTime: { value: 0 },
                    uOpacity: { value: 0.0 },
                    uPrimaryColor: { value: COLOR_PRISMS[0].primary.clone() }
                },
                vertexShader: `
                    varying vec2 vUv;
                    void main() {
                        vUv = uv * 2.0 - 1.0;
                        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                    }
                `,
                fragmentShader: `
                    uniform float uTime;
                    uniform float uOpacity;
                    uniform vec3 uPrimaryColor;
                    varying vec2 vUv;
                    void main() {
                        if (uOpacity <= 0.005) discard;
                        float d = length(vUv);
                        float flare = exp(-d * 6.2) * (0.8 + 0.2 * sin(uTime * 5.0));
                        float intensity = flare * uOpacity;
                        gl_FragColor = vec4(uPrimaryColor * intensity * 1.6, clamp(intensity, 0.0, 1.0));
                    }
                `
            });
        }

        function createSculptedArmorPlateGeometry(width = 0.75, height = 1.65, depth = 0.22) {
            const geom = new THREE.BufferGeometry();
            const hw = width * 0.5;
            const hh = height * 0.5;
            const hd = depth * 0.5;
            const vertices = new Float32Array([
                0, hh, 0,
                hw, hh * 0.2, 0,
                hw * 0.65, -hh * 0.65, 0,
                0, -hh, 0,
               -hw * 0.65, -hh * 0.65, 0,
               -hw, hh * 0.2, 0,
                0, hh * 0.1, hd,
                0, hh * 0.1, -hd
            ]);
            const indices = [
                0, 5, 6,  0, 6, 1,  1, 6, 2,  2, 6, 3,  3, 6, 4,  4, 6, 5,
                0, 7, 5,  0, 1, 7,  1, 2, 7,  2, 3, 7,  3, 4, 7,  4, 5, 7
            ];
            geom.setIndex(indices);
            geom.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
            geom.computeVertexNormals();
            return geom;
        }

        /**
         * Builds a sculpted, tapered leading-edge outline ribbon along the top border of a wing
         */
        function createLeadingEdgeOutlineGeometry(curve, side, segments = 72) {
            const geom = new THREE.BufferGeometry();
            const positions = [];
            const uvs = [];
            const indices = [];

            for (let i = 0; i <= segments; i++) {
                const t = i / segments;
                const pt = curve.getPoint(t);
                // Thicker calligraphic crest at shoulder & carpal wrist, tapering cleanly to a needle point at the wingtip
                const thickness = (0.28 * Math.sin(t * Math.PI * 0.85 + 0.18) + 0.10) * (1.0 - Math.pow(t, 2.2) * 0.82);

                // Bottom edge of the outline trim (blends into the upper covert feathers)
                positions.push(pt.x, pt.y - thickness * 0.35, pt.z + 0.16);
                uvs.push(t, 0.0);

                // Top razor-edge crest of the wing outline
                positions.push(pt.x - side * thickness * 0.18, pt.y + thickness * 0.85, pt.z + 0.22);
                uvs.push(t, 1.0);
            }

            for (let i = 0; i < segments; i++) {
                const a = i * 2;
                const b = a + 1;
                const c = a + 2;
                const d = a + 3;
                indices.push(a, c, b);
                indices.push(b, c, d);
            }

            geom.setIndex(indices);
            geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
            geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
            geom.computeVertexNormals();
            return geom;
        }

        /**
         * Builds a single symmetrical Hawk / Raptor Wing (side = +1 Right Wing, -1 Left Wing)
         * Split into an articulated Inner Wing (shoulder -> carpal wrist) and Outer Hand/Manus
         * (carpal wrist -> wingtip) so bird flapping animations fold and sweep realistically!
         */
        function buildSingleWing(side, standardFeatherGeo, primaryFeatherGeo) {
            const wingGroup = new THREE.Group();

            // Articulated Hawk Skeletal Curve:
            // Shoulder (0.55, -0.35) -> Elevated Carpal Wrist Joint (3.30, 2.18) -> Swept Pointed Manus Tip (6.75, 0.52)
            const shoulderPt = new THREE.Vector3(side * 0.55, -0.35, 0.08);
            const midForearmPt = new THREE.Vector3(side * 1.85, 1.05, 0.16);
            const carpalWristPt = new THREE.Vector3(side * 3.30, 2.18, 0.18);
            const midManusPt = new THREE.Vector3(side * 5.08, 1.62, 0.05);
            const wingTipPt = new THREE.Vector3(side * 6.75, 0.52, -0.14);

            const wingCurve = new THREE.CatmullRomCurve3([
                shoulderPt,
                midForearmPt,
                carpalWristPt,
                midManusPt,
                wingTipPt
            ]);

            // Articulated Outer Wing Pivot positioned right at the Carpal Wrist Joint
            const outerWingPivot = new THREE.Group();
            outerWingPivot.position.copy(carpalWristPt);
            wingGroup.add(outerWingPivot);
            wingOuterAssemblies.push({ pivot: outerWingPivot, side });

            // Primary Luminous Energy Tendon / Skeletal Leading Edge
            const tubeGeo = new THREE.TubeGeometry(wingCurve, 64, 0.13, 12, false);
            const spineMesh = new THREE.Mesh(tubeGeo, spineBrushMat);
            wingGroup.add(spineMesh);
            wingGroup.userData.spineMesh = spineMesh;

            // Sculpted Top Leading-Edge Outline Crest (Reinforces top silhouette of the wing)
            const topOutlineGeo = createLeadingEdgeOutlineGeometry(wingCurve, side, 72);
            const topOutlineMesh = new THREE.Mesh(topOutlineGeo, topOutlineMat);
            wingGroup.add(topOutlineMesh);
            wingGroup.userData.topOutlineMesh = topOutlineMesh;

            // Secondary Inner Energy Tendon (Patagial membrane leading-edge energy line)
            const patagiumCurve = new THREE.CatmullRomCurve3([
                new THREE.Vector3(side * 0.52, -0.58, 0.05),
                new THREE.Vector3(side * 2.05, 0.72, 0.12),
                new THREE.Vector3(side * 3.35, 1.85, 0.14)
            ]);
            const patagiumMesh = new THREE.Mesh(
                new THREE.TubeGeometry(patagiumCurve, 32, 0.07, 8, false),
                spineBrushMat
            );
            wingGroup.add(patagiumMesh);
            wingGroup.userData.patagiumMesh = patagiumMesh;

            // Spiritual Wing Armor Plates attached to Inner Forearm & Outer Carpal/Manus
            const pauldronGeo = createSculptedArmorPlateGeometry(1.05, 1.95, 0.26);
            const vambraceGeo = createSculptedArmorPlateGeometry(0.68, 1.65, 0.20);
            const wristBladeGeo = createSculptedArmorPlateGeometry(0.62, 1.75, 0.18);
            const pinionGuardGeo = createSculptedArmorPlateGeometry(0.45, 1.35, 0.14);

            // 1. Shoulder Pauldron Armor (75% -> 130%)
            const shoulderPlate = new THREE.Mesh(pauldronGeo, armorMat);
            shoulderPlate.position.set(side * 0.92, 0.22, 0.30);
            shoulderPlate.rotation.set(0.08, side * 0.24, -side * 0.64);
            wingGroup.add(shoulderPlate);
            wingArmorPieces.push({ mesh: shoulderPlate, side, baseScale: 1.0, unlockStart: 0.75, unlockEnd: 1.25 });

            // 2. Forearm Leading-Edge Vambrace Plate (105% -> 155%)
            const forearmPlate = new THREE.Mesh(vambraceGeo, armorMat);
            forearmPlate.position.set(side * 2.15, 1.28, 0.30);
            forearmPlate.rotation.set(0.06, side * 0.18, -side * 0.78);
            wingGroup.add(forearmPlate);
            wingArmorPieces.push({ mesh: forearmPlate, side, baseScale: 1.05, unlockStart: 1.05, unlockEnd: 1.55 });

            // 3. Elevated Carpal Wrist Crest Blade (125% -> 175%)
            const wristBlade = new THREE.Mesh(wristBladeGeo, armorMat);
            wristBlade.position.set(side * 0.12, 0.14, 0.24);
            wristBlade.rotation.set(0.05, side * 0.14, -side * 1.18);
            outerWingPivot.add(wristBlade);
            wingArmorPieces.push({ mesh: wristBlade, side, baseScale: 1.1, unlockStart: 1.25, unlockEnd: 1.75 });

            // 4. Outer Manus Swept Energy Fin Guard (145% -> 200%)
            const outerFinGuard = new THREE.Mesh(pinionGuardGeo, armorMat);
            outerFinGuard.position.set(side * 1.65, -0.45, 0.18);
            outerFinGuard.rotation.set(0.04, -side * 0.12, -side * 1.38);
            outerWingPivot.add(outerFinGuard);
            wingArmorPieces.push({ mesh: outerFinGuard, side, baseScale: 1.15, unlockStart: 1.45, unlockEnd: 1.98 });

            function addRaptorFeather(opts) {
                const {
                    curveT,
                    offsetX = 0,
                    offsetY = 0,
                    offsetZ = 0,
                    length,
                    width,
                    localAngle,
                    rotY = 0,
                    rotX = 0.06,
                    unlockStart,
                    unlockEnd,
                    ratio = 0.5,
                    tierName = 'covert',
                    usePrimaryGeo = false,
                    attachOuter = false,
                    thicknessBoost = 0.45
                } = opts;

                const anchor = wingCurve.getPoint(curveT);
                const geom = usePrimaryGeo ? primaryFeatherGeo : standardFeatherGeo;
                const featherMesh = new THREE.Mesh(geom, featherMat);

                const rotZ = side === 1 ? localAngle : -localAngle;
                if (attachOuter) {
                    featherMesh.position.set(
                        anchor.x - carpalWristPt.x + side * offsetX,
                        anchor.y - carpalWristPt.y + offsetY,
                        anchor.z - carpalWristPt.z + offsetZ
                    );
                    outerWingPivot.add(featherMesh);
                } else {
                    featherMesh.position.set(
                        anchor.x + side * offsetX,
                        anchor.y + offsetY,
                        anchor.z + offsetZ
                    );
                    wingGroup.add(featherMesh);
                }

                const finalRotY = side * rotY;
                featherMesh.rotation.set(rotX, finalRotY, rotZ);

                wingFeathers.push({
                    mesh: featherMesh,
                    side,
                    targetLength: length,
                    targetWidth: width,
                    baseRotZ: rotZ,
                    unlockStart,
                    unlockEnd,
                    ratio,
                    tierName,
                    thicknessBoost
                });
            }

            // 1. LESSER COVERTS (8 imbricated leading-edge feathers with alternating chevron tilt, 3% -> 28%)
            for (let i = 0; i < 8; i++) {
                const r = i / 7;
                const altPattern = (i % 2 === 0 ? 1 : -1) * 0.14;
                addRaptorFeather({
                    curveT: 0.04 + r * 0.44,
                    offsetY: -0.05 + (i % 2) * 0.04,
                    offsetZ: 0.25 - r * 0.02 + (i % 2) * 0.03,
                    length: 1.06 + Math.sin(r * Math.PI) * 0.38 + (i % 2) * 0.12,
                    width: 0.56,
                    localAngle: -2.42 + r * 0.48 + altPattern,
                    rotY: 0.18 - r * 0.12 + altPattern * 0.6,
                    rotX: 0.15 + (i % 2) * 0.06,
                    unlockStart: 0.03 + r * 0.08,
                    unlockEnd: 0.22 + r * 0.08,
                    ratio: r,
                    tierName: 'lesser_covert',
                    thicknessBoost: 0.42
                });
            }

            // 2. MEDIAN & GREATER COVERTS (10 overlapping mid-wing feathers in rhythmic herringbone fan, 15% -> 48%)
            for (let i = 0; i < 10; i++) {
                const r = i / 9;
                const isOuter = r > 0.55;
                const weaveAngle = (i % 2 === 0 ? -0.16 : 0.12);
                addRaptorFeather({
                    curveT: 0.08 + r * 0.62,
                    offsetY: -0.14,
                    offsetZ: 0.17 - r * 0.04 + (i % 2) * 0.04,
                    length: 1.66 + Math.sin(r * Math.PI * 0.85) * 0.72 + (i % 2 === 0 ? 0.16 : 0.0),
                    width: 0.70,
                    localAngle: -2.56 + r * 0.68 + weaveAngle,
                    rotY: 0.14 - r * 0.18 - weaveAngle * 0.5,
                    rotX: 0.10 + (i % 2) * 0.05,
                    unlockStart: 0.15 + r * 0.12,
                    unlockEnd: 0.36 + r * 0.12,
                    ratio: r,
                    tierName: 'greater_covert',
                    attachOuter: isOuter,
                    thicknessBoost: 0.46
                });
            }

            // 3. ALULA ("Thumb" tuft of 3 crisp feathers projecting upward/outward at carpal wrist, 30% -> 55%)
            for (let i = 0; i < 3; i++) {
                const r = i / 2;
                addRaptorFeather({
                    curveT: 0.49 + r * 0.045,
                    offsetX: 0.08 + r * 0.06,
                    offsetY: 0.08 - r * 0.04,
                    offsetZ: 0.28 + r * 0.03,
                    length: 1.32 + r * 0.38,
                    width: 0.44,
                    localAngle: -1.18 - r * 0.28,
                    rotY: 0.24,
                    rotX: 0.18,
                    unlockStart: 0.30 + r * 0.05,
                    unlockEnd: 0.50 + r * 0.05,
                    ratio: r,
                    tierName: 'alula',
                    attachOuter: true,
                    thicknessBoost: 0.38
                });
            }

            // 4. SECONDARIES (12 broad inner flight feathers in stepped architectural cascade, 28% -> 66%)
            for (let i = 0; i < 12; i++) {
                const r = i / 11;
                const stepOffset = (i % 3 - 1) * 0.07;
                addRaptorFeather({
                    curveT: 0.06 + r * 0.44,
                    offsetY: -0.18,
                    offsetZ: 0.04 - r * 0.03 + (i % 2) * 0.025,
                    length: 2.78 + Math.sin(r * Math.PI * 0.75) * 0.82 + (i % 2 === 0 ? 0.18 : -0.06),
                    width: 0.84,
                    localAngle: -2.92 + r * 0.38 + stepOffset,
                    rotY: 0.08 - r * 0.12,
                    rotX: 0.06,
                    unlockStart: 0.28 + r * 0.14,
                    unlockEnd: 0.52 + r * 0.14,
                    ratio: r,
                    tierName: 'secondary',
                    thicknessBoost: 0.48
                });
            }

            // 5. PRIMARIES (10 long, asymmetrical, emarginated outer hawk flight feathers fanning to sharp wingtip, 50% -> 100%)
            for (let i = 0; i < 10; i++) {
                const r = i / 9;
                const primaryProfile = Math.sin(Math.pow(r, 0.78) * Math.PI * 0.84 + 0.18);
                const length = 3.38 + primaryProfile * 2.30 + (i % 2 === 0 ? 0.15 : 0.0);
                const localAngle = -2.44 + Math.pow(r, 0.92) * 0.96 + (i % 2 === 0 ? 0.04 : -0.03);

                addRaptorFeather({
                    curveT: 0.52 + r * 0.47,
                    offsetY: -0.10,
                    offsetZ: -0.02 - r * 0.08 + (i % 2) * 0.03,
                    length,
                    width: 0.86 - r * 0.14,
                    localAngle,
                    rotY: -0.06 - r * 0.24,
                    rotX: 0.04 - r * 0.08,
                    unlockStart: 0.50 + r * 0.24,
                    unlockEnd: 0.76 + r * 0.24,
                    ratio: r,
                    tierName: 'primary',
                    usePrimaryGeo: r > 0.35,
                    attachOuter: true,
                    thicknessBoost: 0.52
                });
            }

            // 6. ARCHITECTURAL COUNTER-SWEPT MANTLE & SERAPHIC CREST PLUMES (22 multi-directional patterned plumes, 85% -> 200%)
            // 6A. Upper Ascending Shoulder & Carpal Crown Plumes (sweeping upward/outward in a dramatic V-crest)
            for (let i = 0; i < 6; i++) {
                const r = i / 5;
                const isOuter = r >= 0.5;
                addRaptorFeather({
                    curveT: 0.14 + r * 0.44,
                    offsetY: 0.08,
                    offsetZ: 0.14 - r * 0.04,
                    length: 1.55 + Math.sin(r * Math.PI) * 0.85,
                    width: 0.62,
                    // Swept upward & outward counter to the downward flight feathers!
                    localAngle: -0.78 - r * 0.36 + (i % 2 === 0 ? 0.10 : -0.08),
                    rotY: -0.18 + r * 0.14,
                    rotX: -0.12,
                    unlockStart: 0.85 + r * 0.45,
                    unlockEnd: 1.15 + r * 0.48,
                    ratio: r,
                    tierName: 'crown_crest',
                    usePrimaryGeo: true,
                    attachOuter: isOuter,
                    thicknessBoost: 0.48
                });
            }

            // 6B. Cross-Layered Architectural Under-Pinions (alternating inward-tucked & outward-splayed scimitar plumes)
            for (let i = 0; i < 16; i++) {
                const r = i / 15;
                const isOuter = r >= 0.48;
                const spanProfile = Math.sin(r * Math.PI * 0.88 + 0.15);
                // Rhythmic alternating counter-angle pattern so plumes weave across the main silhouette
                const counterFan = (i % 2 === 0) ? (0.26 - r * 0.12) : (-0.24 + r * 0.14);
                addRaptorFeather({
                    curveT: 0.10 + r * 0.86,
                    offsetY: -0.22,
                    offsetZ: -0.18 - r * 0.06 + (i % 2) * 0.05,
                    length: 2.95 + spanProfile * 2.65 + (i % 2 === 0 ? 0.28 : -0.12),
                    width: 0.96 - r * 0.12,
                    localAngle: -2.82 + Math.pow(r, 0.95) * 1.24 + counterFan,
                    rotY: 0.06 - r * 0.22 + (i % 2 === 0 ? 0.14 : -0.14),
                    rotX: 0.02 - r * 0.06,
                    unlockStart: 1.00 + r * 0.65,
                    unlockEnd: 1.28 + r * 0.68,
                    ratio: r,
                    tierName: 'ascended_plume',
                    usePrimaryGeo: r > 0.45,
                    attachOuter: isOuter,
                    thicknessBoost: 0.58
                });
            }

            return wingGroup;
        }

        function buildFallingFeathersSystem(featherGeo) {
            fallingFeathersGroup = new THREE.Group();
            wingsRoot.add(fallingFeathersGroup);

            const count = 55;
            for (let i = 0; i < count; i++) {
                const mesh = new THREE.Mesh(featherGeo, fallingFeatherMat);
                const data = {
                    mesh,
                    threshold: (i / count) * 0.92,
                    speedY: 0.62 + Math.random() * 0.88,
                    swayFreq: 1.15 + Math.random() * 1.35,
                    swayAmp: 0.52 + Math.random() * 0.82,
                    spinSpeed: (Math.random() - 0.5) * 1.45,
                    phase: Math.random() * Math.PI * 2,
                    scaleW: 0.26 + Math.random() * 0.24,
                    scaleL: 0.72 + Math.random() * 0.65,
                    x: 0,
                    y: 0,
                    z: 0
                };
                resetFallingFeather(data, true);
                fallingFeathers.push(data);
                fallingFeathersGroup.add(mesh);
            }
        }

        function resetFallingFeather(f, randomY = false) {
            const side = Math.random() > 0.5 ? 1 : -1;
            const span = 1.0 + Math.random() * 5.2;
            f.x = side * span;
            f.y = randomY ? (Math.random() * 10.0 - 6.0) : (0.8 + Math.random() * 1.8);
            f.z = (Math.random() - 0.5) * 2.2;
            f.mesh.position.set(f.x, f.y, f.z);
        }

        function buildSceneObjects() {
            createMaterials();
            wingsRoot = new THREE.Group();
            scene.add(wingsRoot);

            // 0. Central Dormant Ember Spark (0% - 25%)
            centerCoreMesh = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), coreSparkMat);
            centerCoreMesh.position.set(0, 0.2, 0);
            wingsRoot.add(centerCoreMesh);

            // 1. Twin Volumetric Wing Aura Glow
            wingBackGlowMesh = new THREE.Mesh(new THREE.PlaneGeometry(20.5, 13.5), auraGlowMat);
            wingBackGlowMesh.position.set(0, 0.25, -0.6);
            wingsRoot.add(wingBackGlowMesh);

            // 2. Sculpted Asymmetrical Hawk Feather Geometries (Standard & Emarginated Outer Primary)
            const standardFeatherGeo = createHawkFeatherGeometry(24, 10, 0.0);
            const primaryFeatherGeo = createHawkFeatherGeometry(28, 10, 1.0);
            rightWingGroup = buildSingleWing(1, standardFeatherGeo, primaryFeatherGeo);
            leftWingGroup = buildSingleWing(-1, standardFeatherGeo, primaryFeatherGeo);
            wingsRoot.add(rightWingGroup, leftWingGroup);

            // 3. Falling Abstract Hawk Energy Feathers System
            buildFallingFeathersSystem(standardFeatherGeo);

            // 5. Sumi-e Ink & Prism Spark Particles
            const count = 420;
            const pGeo = new THREE.BufferGeometry();
            const positions = new Float32Array(count * 3);
            const colors = new Float32Array(count * 3);
            const particleMeta = [];

            for (let i = 0; i < count; i++) {
                const x = (Math.random() - 0.5) * 14.0;
                const y = (Math.random() - 0.5) * 9.0;
                const z = (Math.random() - 0.5) * 3.0;
                positions[i * 3] = x;
                positions[i * 3 + 1] = y;
                positions[i * 3 + 2] = z;

                const isGlow = Math.random() > 0.35;
                colors[i * 3] = isGlow ? 1.0 : 0.08;
                colors[i * 3 + 1] = isGlow ? 0.85 : 0.09;
                colors[i * 3 + 2] = isGlow ? 0.50 : 0.12;
                particleMeta.push({ isGlow, speed: 0.3 + Math.random() * 0.7 });
            }
            pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
            pGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
            pGeo.userData.meta = particleMeta;

            const pMat = new THREE.PointsMaterial({
                size: 0.095,
                vertexColors: true,
                transparent: true,
                opacity: 0.8,
                depthWrite: false
            });
            dustPoints = new THREE.Points(pGeo, pMat);
            wingsRoot.add(dustPoints);

            // 6. Scene Lighting Rig
            keyLight = new THREE.DirectionalLight(0xfff1d6, 1.8);
            keyLight.position.set(6, 9, 8);
            scene.add(keyLight);

            rimLight = new THREE.DirectionalLight(0x8ec5ff, 1.4);
            rimLight.position.set(-8, -5, -6);
            scene.add(rimLight);

            corePointLight = new THREE.PointLight(0xffcf70, 2.2, 22);
            corePointLight.position.set(0, 0.3, 1.6);
            scene.add(corePointLight);
        }

        function applyColorPrism(index) {
            state.activePrismIndex = index;
            const prism = COLOR_PRISMS[index];

            [featherMat, fallingFeatherMat].forEach(mat => {
                mat.uniforms.uPrimaryColor.value.copy(prism.primary);
                mat.uniforms.uSecondaryColor.value.copy(prism.secondary);
                mat.uniforms.uInkDark.value.copy(prism.inkDark);
                mat.uniforms.uInkMid.value.copy(prism.inkMid);
                mat.uniforms.uIridescent.value = prism.iridescent;
            });

            spineBrushMat.uniforms.uPrimaryColor.value.copy(prism.primary);
            spineBrushMat.uniforms.uSecondaryColor.value.copy(prism.secondary);
            spineBrushMat.uniforms.uInkDark.value.copy(prism.inkDark);
            spineBrushMat.uniforms.uIridescent.value = prism.iridescent;

            topOutlineMat.uniforms.uPrimaryColor.value.copy(prism.primary);
            topOutlineMat.uniforms.uSecondaryColor.value.copy(prism.secondary);
            topOutlineMat.uniforms.uInkDark.value.copy(prism.inkDark);
            topOutlineMat.uniforms.uIridescent.value = prism.iridescent;

            armorMat.uniforms.uArmorBase.value.copy(prism.armorBase);
            armorMat.uniforms.uArmorRim.value.copy(prism.armorRim);
            armorMat.uniforms.uPrimaryColor.value.copy(prism.primary);
            armorMat.uniforms.uIridescent.value = prism.iridescent;

            auraGlowMat.uniforms.uPrimaryColor.value.copy(prism.primary);
            auraGlowMat.uniforms.uSecondaryColor.value.copy(prism.secondary);
            auraGlowMat.uniforms.uIridescent.value = prism.iridescent;

            coreSparkMat.uniforms.uPrimaryColor.value.copy(prism.primary);

            keyLight.color.setHex(prism.lightHex);
            rimLight.color.setHex(prism.rimHex);
            corePointLight.color.setHex(prism.lightHex);

            if (dustPoints) {
                const colAttr = dustPoints.geometry.attributes.color;
                const meta = dustPoints.geometry.userData.meta;
                for (let i = 0; i < meta.length; i++) {
                    if (meta[i].isGlow) {
                        colAttr.setXYZ(i, prism.primary.r, prism.primary.g, prism.primary.b);
                    } else {
                        colAttr.setXYZ(i, prism.inkDark.r * 2.2, prism.inkDark.g * 2.2, prism.inkDark.b * 2.2);
                    }
                }
                colAttr.needsUpdate = true;
            }
        }

        function applyWingEvolutionAndPhysics(pct, dt, elapsed) {
            const p = pct / 100.0; // 0.0 to 2.0
            const overcharge = Math.max(0.0, p - 1.0); // 0.0 (at 100%) -> 1.0 (at 200%)
            const fMode = FLIGHT_MODES[state.flightMode] || FLIGHT_MODES.glide;

            // 0. Central Dormant Ember Spark (visible at 0% -> fades as wings manifest)
            const sparkOp = 1.0 - smoothstep(0.08, 0.35, p);
            coreSparkMat.uniforms.uOpacity.value = sparkOp;
            centerCoreMesh.visible = sparkOp > 0.01;

            // 1. Calligraphic Wing Spine, Patagium Tendon & Top Leading-Edge Outline Crest
            const spineVis = smoothstep(0.01, 0.22, p);
            spineBrushMat.uniforms.uOpacity.value = spineVis;
            topOutlineMat.uniforms.uOpacity.value = smoothstep(0.05, 0.45, p) * (0.72 + overcharge * 0.28);
            topOutlineMat.uniforms.uProgress.value = p;

            rightWingGroup.userData.spineMesh.visible = spineVis > 0.01;
            leftWingGroup.userData.spineMesh.visible = spineVis > 0.01;
            rightWingGroup.userData.patagiumMesh.visible = spineVis > 0.01;
            leftWingGroup.userData.patagiumMesh.visible = spineVis > 0.01;
            rightWingGroup.userData.topOutlineMesh.visible = spineVis > 0.01;
            leftWingGroup.userData.topOutlineMesh.visible = spineVis > 0.01;

            // 2. Realistic Avian Wing Flapping Kinematics (Glide, Slow, Fast, Very Fast)
            const phase = elapsed * fMode.freq;
            // Asymmetric downstroke (snappy power stroke) vs upstroke (graceful recovery)
            const rawSin = Math.sin(phase);
            const powerStroke = rawSin + 0.22 * Math.sin(2.0 * phase);
            const delayedWristPhase = Math.sin(phase - 0.65);

            const scaleMod = 0.55 + Math.min(1.0, p) * 0.45;
            const surgeBoost = state.surgePulse * 0.14;

            // Shoulder sweep (yaw Y) & vertical power beat (roll Z) & feather pitch (X)
            const shoulderYaw = powerStroke * fMode.ampY * scaleMod + surgeBoost;
            const shoulderRoll = Math.cos(phase - 0.25) * fMode.ampZ * scaleMod;
            const shoulderPitch = Math.sin(phase) * fMode.tiltX * scaleMod;

            rightWingGroup.rotation.y = -0.08 - shoulderYaw;
            rightWingGroup.rotation.z = shoulderRoll;
            rightWingGroup.rotation.x = shoulderPitch;

            leftWingGroup.rotation.y = 0.08 + shoulderYaw;
            leftWingGroup.rotation.z = -shoulderRoll;
            leftWingGroup.rotation.x = shoulderPitch;

            // Articulated Carpal Wrist & Outer Hand/Primaries folding & sweeping behind the forearm
            wingOuterAssemblies.forEach((asm) => {
                const wristFoldY = delayedWristPhase * fMode.wristBend * scaleMod;
                const wristFoldZ = Math.cos(phase - 0.85) * (fMode.wristBend * 0.68) * scaleMod;
                asm.pivot.rotation.y = -asm.side * wristFoldY;
                asm.pivot.rotation.z = asm.side * wristFoldZ;
            });

            // Aerodynamic body lift & recoil synchronized with the downstroke
            const aerodynamicLiftY = -Math.cos(phase - 0.25) * fMode.liftAmp * scaleMod;
            wingsRoot.position.y = aerodynamicLiftY;

            // 3. Individual Sculpted Hawk Feathers Unfurling & Thickening (0% -> 200%)
            wingFeathers.forEach((f) => {
                const grow = smoothstep(f.unlockStart, f.unlockEnd, p);
                f.mesh.visible = grow > 0.01;
                if (grow > 0.01) {
                    // Progressive thickness & volume boost from 100% -> 200%
                    const thickMult = 1.0 + overcharge * f.thicknessBoost;
                    const lengthMult = 1.0 + overcharge * 0.16;
                    const curW = f.targetWidth * (0.25 + 0.75 * grow) * thickMult;
                    const curL = f.targetLength * (0.05 + 0.95 * grow) * lengthMult;
                    const curZ = 1.0 + overcharge * 0.65; // Deeper 3D airfoil camber thickness
                    f.mesh.scale.set(curW, curL, curZ);

                    const flexAmp = (f.tierName === 'primary' || f.tierName === 'ascended_plume') ? 0.055 : 0.025;
                    const flapFlex = delayedWristPhase * (fMode.wristBend * 0.24) * f.ratio;
                    const wave = Math.sin(elapsed * (2.1 + fMode.freq * 0.45) - f.ratio * 3.8) * flexAmp * grow;
                    f.mesh.rotation.z = f.baseRotZ + (f.side * (wave + flapFlex));
                }
            });

            // 4. Spiritual Aura Wing Armor Plates (75% -> 200%)
            const globalArmorVis = smoothstep(0.75, 1.05, p);
            armorMat.uniforms.uArmorAlpha.value = globalArmorVis;
            armorMat.uniforms.uProgress.value = p;
            wingArmorPieces.forEach((ap) => {
                const pieceVis = smoothstep(ap.unlockStart, ap.unlockEnd, p);
                ap.mesh.visible = pieceVis > 0.01;
                if (pieceVis > 0.01) {
                    const s = ap.baseScale * (0.22 + 0.78 * pieceVis) * (1.0 + overcharge * 0.14);
                    ap.mesh.scale.setScalar(s);
                }
            });

            // 5. Falling Abstract Energy Feathers Cascade
            const shedBoost = 1.0 + (fMode.freq - 1.35) * 0.12 + overcharge * 0.25;
            fallingFeathers.forEach((f) => {
                const activeVis = smoothstep(f.threshold, Math.min(1.85, f.threshold + 0.16), p);
                f.mesh.visible = activeVis > 0.02 && state.fallSpeed > 0.01;
                if (!f.mesh.visible) return;

                f.y -= f.speedY * state.fallSpeed * shedBoost * dt;
                const swayX = Math.sin(elapsed * f.swayFreq + f.phase) * f.swayAmp;
                const swayZ = Math.cos(elapsed * f.swayFreq * 0.8 + f.phase) * 0.45;

                if (f.y < -6.4) {
                    resetFallingFeather(f, false);
                }

                f.mesh.position.set(f.x + swayX, f.y, f.z + swayZ);
                f.mesh.rotation.z = Math.sin(elapsed * f.swayFreq + f.phase) * 0.65;
                f.mesh.rotation.y += f.spinSpeed * dt;
                f.mesh.rotation.x = Math.cos(elapsed * 1.3 + f.phase) * 0.45;

                const s = Math.min(1.25, activeVis) * (1.0 + overcharge * 0.22);
                f.mesh.scale.set(f.scaleW * s, f.scaleL * s, 1.0);
            });

            // 6. Ambient Ink & Prism Spark Drift
            if (dustPoints) {
                const pos = dustPoints.geometry.attributes.position.array;
                const meta = dustPoints.geometry.userData.meta;
                for (let i = 0; i < meta.length; i++) {
                    pos[i * 3 + 1] -= meta[i].speed * state.fallSpeed * shedBoost * dt * 0.65;
                    if (pos[i * 3 + 1] < -4.5) {
                        pos[i * 3 + 1] = 4.5;
                    }
                }
                dustPoints.geometry.attributes.position.needsUpdate = true;
                dustPoints.material.opacity = 0.2 + Math.min(0.75, 0.55 * p);
            }

            auraGlowMat.uniforms.uProgress.value = p;
            corePointLight.intensity = (0.5 + p * 1.45 * state.powerIntensity + state.surgePulse * 2.4);
        }


    buildSceneObjects();
    // The source shaders light themselves; avoid relighting the entire world.
    scene.remove(keyLight,rimLight,corePointLight);
    scene.name='Sumi-e Seraphic Hawk Wings';
    state.progress=state.targetProgress=Math.max(0,Math.min(200,Number(progress)||0));
    applyColorPrism(Math.max(0,Math.min(COLOR_PRISMS.length-1,Math.floor(Number(prismIndex)||0))));
    const visibilityUniforms=[featherMat,fallingFeatherMat,spineBrushMat,topOutlineMat,armorMat,auraGlowMat,coreSparkMat].map(installWingShaderVisibility);
    bindAuthoredShaderSpace(scene);
    let t=0;
    function update(delta=0, options={}) {
      const dt=Math.min(0.05,Math.max(0,Number(delta)||0)); t+=dt;
      if(Number.isFinite(options.progress))state.targetProgress=Math.max(0,Math.min(200,options.progress));
      if(FLIGHT_MODES[options.flightMode])state.flightMode=options.flightMode;
      if(Number.isInteger(options.prismIndex)&&COLOR_PRISMS[options.prismIndex]&&options.prismIndex!==state.activePrismIndex)applyColorPrism(options.prismIndex);
            if (Math.abs(state.targetProgress - state.progress) > 0.05) {
                state.progress += (state.targetProgress - state.progress) * Math.min(1, dt * 4.5);
            } else if (state.progress !== state.targetProgress) {
                state.progress = state.targetProgress;
            }

            state.surgePulse = Math.max(0.0, state.surgePulse - dt * 1.45);

            state.rotX += (state.targetRotX - state.rotX) * Math.min(1, dt * 8);
            state.rotY += (state.targetRotY - state.rotY) * Math.min(1, dt * 8);

            wingsRoot.rotation.x = state.rotX + state.mouseNDC.y * 0.12;
            wingsRoot.rotation.y = state.rotY + state.mouseNDC.x * 0.16;

            const pNorm = state.progress / 100.0;
            const flapSpeedNorm = (FLIGHT_MODES[state.flightMode]?.freq || 1.35) / 4.0;
            [featherMat, fallingFeatherMat].forEach(mat => {
                mat.uniforms.uTime.value = t;
                mat.uniforms.uProgress.value = pNorm;
                mat.uniforms.uPower.value = state.powerIntensity;
                mat.uniforms.uTurbulence.value = state.inkTurbulence;
                mat.uniforms.uSurge.value = state.surgePulse;
                mat.uniforms.uFlapSpeed.value = flapSpeedNorm;
            });

            spineBrushMat.uniforms.uTime.value = t;
            spineBrushMat.uniforms.uPower.value = state.powerIntensity;
            spineBrushMat.uniforms.uTurbulence.value = state.inkTurbulence;

            topOutlineMat.uniforms.uTime.value = t;
            topOutlineMat.uniforms.uPower.value = state.powerIntensity;

            armorMat.uniforms.uTime.value = t;
            armorMat.uniforms.uPower.value = state.powerIntensity;
            armorMat.uniforms.uSurge.value = state.surgePulse;

            auraGlowMat.uniforms.uTime.value = t;
            auraGlowMat.uniforms.uPower.value = state.powerIntensity;
            auraGlowMat.uniforms.uSurge.value = state.surgePulse;

            coreSparkMat.uniforms.uTime.value = t;

            applyWingEvolutionAndPhysics(state.progress, dt, t);
            // Local camera suppression is applied AFTER the authored pulse/evolution.
            // A missing option (remote players and previews) retains the original artwork.
            const visibility=Number.isFinite(options.cameraVisibility)?Math.max(0,Math.min(1,options.cameraVisibility)):1;
            for(const uniform of visibilityUniforms)uniform.value=visibility;
            dustPoints.material.opacity*=visibility;
            wingsRoot.visible=visibility>WING_CAMERA_FADE.hiddenAlpha;


    }
    update(0);
    return {group:scene,update,pulse(){state.surgePulse=1.5;},dispose(){disposeAuthoredObjects(scene);}};
}
