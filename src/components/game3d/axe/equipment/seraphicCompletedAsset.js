// Owner-authored replacement: seraphic_cape_winged_energy_halo_low_poly_3d_showcase_webgpu_dx12.html.
// The showcase runs WebGLRenderer; reuse Fallen Sky's existing WebGL-compatible world,
// not its own scene, UI, renderer, camera, lights or animation loop.
import * as THREE from 'three';
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const lerp=(a,b,t)=>a+(b-a)*t;
const smoothstep=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
export function buildCompletedSeraphicCape(){
 const capeGroup=new THREE.Group();
 const haloGroup=new THREE.Group();
 haloGroup.name='AXE_Seraphic_Beta_Winged_Halo';
 haloGroup.userData.cosmetic=true;
 let mainMantleRef=null,streamers=[];
        function createArmorTextureSet() {
            const size = 512;
            const diffCanvas = document.createElement('canvas');
            const bumpCanvas = document.createElement('canvas');
            diffCanvas.width = bumpCanvas.width = size;
            diffCanvas.height = bumpCanvas.height = size;
            const dCtx = diffCanvas.getContext('2d');
            const bCtx = bumpCanvas.getContext('2d');

            const dImg = dCtx.createImageData(size, size);
            const bImg = bCtx.createImageData(size, size);

            for (let y = 0; y < size; y++) {
                for (let x = 0; x < size; x++) {
                    const i = (y * size + x) * 4;
                    const brush = Math.sin(y * 0.42 + Math.sin(x * 0.05) * 2.5) * 0.5 + 0.5;
                    const micro = ((Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1 + 1) % 1;
                    const bevelGrid = (Math.abs(((x % 64) - 32) / 32) * 0.5 + Math.abs(((y % 64) - 32) / 32) * 0.5);

                    const lum = clamp(218 + brush * 22 + (micro - 0.5) * 18 - bevelGrid * 16, 175, 255);
                    dImg.data[i] = lum * 0.95;
                    dImg.data[i + 1] = lum * 0.98;
                    dImg.data[i + 2] = 255;
                    dImg.data[i + 3] = 255;

                    const bVal = clamp(128 + (brush - 0.5) * 70 + (micro - 0.5) * 55 - bevelGrid * 45, 0, 255);
                    bImg.data[i] = bImg.data[i + 1] = bImg.data[i + 2] = bVal;
                    bImg.data[i + 3] = 255;
                }
            }
            dCtx.putImageData(dImg, 0, 0);
            bCtx.putImageData(bImg, 0, 0);

            const map = new THREE.CanvasTexture(diffCanvas);
            map.wrapS = map.wrapT = THREE.RepeatWrapping;
            map.colorSpace = THREE.SRGBColorSpace;

            const bumpMap = new THREE.CanvasTexture(bumpCanvas);
            bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;

            return { map, bumpMap };
        }

        function createCapeSilkTextureSet() {
            const size = 512;
            const colCanvas = document.createElement('canvas');
            const bumpCanvas = document.createElement('canvas');
            const alphaCanvas = document.createElement('canvas');
            colCanvas.width = bumpCanvas.width = alphaCanvas.width = size;
            colCanvas.height = bumpCanvas.height = alphaCanvas.height = size;

            const cCtx = colCanvas.getContext('2d');
            const bCtx = bumpCanvas.getContext('2d');
            const aCtx = alphaCanvas.getContext('2d');

            // Base celestial white-to-sky-blue silk gradient
            const grad = cCtx.createLinearGradient(0, 0, 0, size);
            grad.addColorStop(0.0, '#f8fafc');
            grad.addColorStop(0.32, '#e0f2fe');
            grad.addColorStop(0.68, '#7dd3fc');
            grad.addColorStop(1.0, '#2563eb');
            cCtx.fillStyle = grad;
            cCtx.fillRect(0, 0, size, size);

            // Micro-weave silk threads + bump
            const cImg = cCtx.getImageData(0, 0, size, size);
            const bImg = bCtx.createImageData(size, size);
            for (let y = 0; y < size; y++) {
                for (let x = 0; x < size; x++) {
                    const i = (y * size + x) * 4;
                    const warp = Math.sin(x * 0.9) * 0.5 + 0.5;
                    const weft = Math.sin(y * 0.9) * 0.5 + 0.5;
                    const weave = (warp * 0.5 + weft * 0.5);
                    const grain = (((Math.sin(x * 41.3 + y * 17.9) * 19341.7) % 1 + 1) % 1) - 0.5;

                    cImg.data[i] = clamp(cImg.data[i] + (weave - 0.5) * 14 + grain * 10, 0, 255);
                    cImg.data[i + 1] = clamp(cImg.data[i + 1] + (weave - 0.5) * 14 + grain * 10, 0, 255);
                    cImg.data[i + 2] = clamp(cImg.data[i + 2] + (weave - 0.5) * 10 + grain * 8, 0, 255);

                    const bVal = clamp(128 + (weave - 0.5) * 110 + grain * 45, 0, 255);
                    bImg.data[i] = bImg.data[i + 1] = bImg.data[i + 2] = bVal;
                    bImg.data[i + 3] = 255;
                }
            }
            cCtx.putImageData(cImg, 0, 0);
            bCtx.putImageData(bImg, 0, 0);

            // Geometric celestial trim & central meridian sigils on cape
            cCtx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
            cCtx.lineWidth = 5;
            cCtx.beginPath();
            cCtx.moveTo(size * 0.5, 24);
            cCtx.lineTo(size * 0.5, size - 48);
            cCtx.stroke();

            // Diamond celestial medallions down the spine
            [110, 210, 310].forEach((cy, idx) => {
                const r = 24 - idx * 3;
                cCtx.strokeStyle = 'rgba(186, 230, 253, 0.92)';
                cCtx.lineWidth = 3;
                cCtx.beginPath();
                cCtx.moveTo(size * 0.5, cy - r);
                cCtx.lineTo(size * 0.5 + r * 0.75, cy);
                cCtx.lineTo(size * 0.5, cy + r);
                cCtx.lineTo(size * 0.5 - r * 0.75, cy);
                cCtx.closePath();
                cCtx.stroke();
            });

            // =========================================================================
            // SUMI-E INK WASH & CALLIGRAPHIC BRUSHWORK ON CAPE FABRIC
            // =========================================================================
            cCtx.save();
            // 1. Soft Sumi-e charcoal-indigo ink wash clouds & smoky hem gradient
            const inkWashBottom = cCtx.createLinearGradient(0, size * 0.42, 0, size);
            inkWashBottom.addColorStop(0.0, 'rgba(15, 23, 42, 0.0)');
            inkWashBottom.addColorStop(0.55, 'rgba(15, 23, 42, 0.34)');
            inkWashBottom.addColorStop(0.85, 'rgba(9, 13, 26, 0.68)');
            inkWashBottom.addColorStop(1.0, 'rgba(5, 8, 18, 0.88)');
            cCtx.fillStyle = inkWashBottom;
            cCtx.fillRect(0, size * 0.42, size, size * 0.58);

            // Asymmetric misty Sumi-e ink-wash blotches across the cloth panels
            const washBlots = [
                { x: size * 0.22, y: size * 0.48, r: 95, alpha: 0.22 },
                { x: size * 0.78, y: size * 0.56, r: 105, alpha: 0.25 },
                { x: size * 0.34, y: size * 0.76, r: 115, alpha: 0.32 },
                { x: size * 0.68, y: size * 0.82, r: 120, alpha: 0.35 },
                { x: size * 0.50, y: size * 0.68, r: 85, alpha: 0.20 }
            ];
            washBlots.forEach(b => {
                const radGrad = cCtx.createRadialGradient(b.x, b.y, b.r * 0.1, b.x, b.y, b.r);
                radGrad.addColorStop(0.0, `rgba(12, 18, 34, ${b.alpha})`);
                radGrad.addColorStop(0.6, `rgba(24, 36, 62, ${b.alpha * 0.55})`);
                radGrad.addColorStop(1.0, 'rgba(15, 23, 42, 0.0)');
                cCtx.fillStyle = radGrad;
                cCtx.beginPath();
                cCtx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
                cCtx.fill();
            });

            // 2. Expressive Sumi-e Tapered Ink Brushstrokes & Dry-Brush Bristle Streaks
            function drawSumiBrushStroke(points, maxWidth, baseAlpha) {
                if (points.length < 2) return;
                for (let i = 0; i < points.length - 1; i++) {
                    const t0 = i / (points.length - 1);
                    const t1 = (i + 1) / (points.length - 1);
                    const taper = Math.sin(Math.pow((t0 + t1) * 0.5, 0.75) * Math.PI);
                    const w = Math.max(1.2, maxWidth * taper);

                    cCtx.strokeStyle = `rgba(10, 15, 28, ${baseAlpha * (0.45 + 0.55 * taper)})`;
                    cCtx.lineWidth = w;
                    cCtx.lineCap = 'round';
                    cCtx.beginPath();
                    cCtx.moveTo(points[i][0], points[i][1]);
                    cCtx.lineTo(points[i + 1][0], points[i + 1][1]);
                    cCtx.stroke();

                    // Dry-brush split bristle hairlines along stroke edges
                    cCtx.strokeStyle = `rgba(15, 23, 42, ${baseAlpha * 0.32})`;
                    cCtx.lineWidth = Math.max(0.7, w * 0.22);
                    cCtx.beginPath();
                    cCtx.moveTo(points[i][0] + w * 0.38, points[i][1] + 2);
                    cCtx.lineTo(points[i + 1][0] + w * 0.42, points[i + 1][1] + 3);
                    cCtx.stroke();
                }
            }

            // Sweeping mountain-wind & crane-wing Sumi-e ink strokes framing the cape
            drawSumiBrushStroke([
                [size * 0.14, size * 0.26],
                [size * 0.24, size * 0.42],
                [size * 0.18, size * 0.62],
                [size * 0.10, size * 0.86]
            ], 14, 0.78);

            drawSumiBrushStroke([
                [size * 0.86, size * 0.26],
                [size * 0.76, size * 0.42],
                [size * 0.82, size * 0.62],
                [size * 0.90, size * 0.86]
            ], 14, 0.78);

            // Inner flowing calligraphic curves echoing seraphic plumage
            drawSumiBrushStroke([
                [size * 0.32, size * 0.34],
                [size * 0.38, size * 0.52],
                [size * 0.29, size * 0.72],
                [size * 0.24, size * 0.92]
            ], 10, 0.68);

            drawSumiBrushStroke([
                [size * 0.68, size * 0.34],
                [size * 0.62, size * 0.52],
                [size * 0.71, size * 0.72],
                [size * 0.76, size * 0.92]
            ], 10, 0.68);

            // Dynamic horizontal wind-slash Sumi-e accents across lower hem
            drawSumiBrushStroke([
                [size * 0.16, size * 0.74],
                [size * 0.38, size * 0.69],
                [size * 0.62, size * 0.73],
                [size * 0.84, size * 0.68]
            ], 8, 0.55);

            // 3. Hand-painted Sumi-e Enso (Zen Circle) behind the center medallion
            cCtx.strokeStyle = 'rgba(12, 18, 34, 0.52)';
            cCtx.lineWidth = 7;
            cCtx.lineCap = 'round';
            cCtx.beginPath();
            cCtx.arc(size * 0.5, 210, 44, -0.35 * Math.PI, 1.48 * Math.PI);
            cCtx.stroke();

            // 4. Ink-splatter flecks near the lower strokes for authentic Sumi-e texture
            const inkFlecks = [
                [0.20, 0.66, 2.4], [0.23, 0.71, 1.5], [0.16, 0.79, 2.0],
                [0.80, 0.65, 2.2], [0.77, 0.73, 1.6], [0.83, 0.80, 2.5],
                [0.44, 0.84, 1.8], [0.56, 0.86, 2.1], [0.49, 0.90, 1.4]
            ];
            inkFlecks.forEach(([fx, fy, fr]) => {
                cCtx.fillStyle = 'rgba(10, 15, 28, 0.62)';
                cCtx.beginPath();
                cCtx.arc(size * fx, size * fy, fr, 0, Math.PI * 2);
                cCtx.fill();
            });
            cCtx.restore();

            // Alpha mask: solid silk upper body tapering into wispy feathered low-poly swallowtails
            const aGrad = aCtx.createLinearGradient(0, 0, 0, size);
            aGrad.addColorStop(0.0, '#ffffff');
            aGrad.addColorStop(0.76, '#f8fafc');
            aGrad.addColorStop(0.92, '#94a3b8');
            aGrad.addColorStop(1.0, '#222222');
            aCtx.fillStyle = aGrad;
            aCtx.fillRect(0, 0, size, size);

            const map = new THREE.CanvasTexture(colCanvas);
            map.colorSpace = THREE.SRGBColorSpace;
            const bumpMap = new THREE.CanvasTexture(bumpCanvas);
            const alphaMap = new THREE.CanvasTexture(alphaCanvas);

            return { map, bumpMap, alphaMap };
        }

        const armorTex = createArmorTextureSet();
        const capeTex = createCapeSilkTextureSet();
        const spiritUniforms = {
            uTime: { value: 0 },
            uGlow: { value: 1.35 },
            uFlowSpeed: { value: 1.15 },
            uBillow: { value: 1.20 },
            uSumiEnabled: { value: 1.0 },
            uColorCore: { value: new THREE.Color(0xffffff) },
            uColorMid: { value: new THREE.Color(0x7dd3fc) },
            uColorTip: { value: new THREE.Color(0x1d4ed8) }
        };

        // Spectral Translucent Energy Material for Halo Wings, Halo Core & Aura Ribbons
        const spiritEnergyMat = new THREE.ShaderMaterial({
            uniforms: spiritUniforms,
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
            blending: THREE.NormalBlending,
            vertexShader: `
                uniform float uTime;
                uniform float uFlowSpeed;
                varying vec2 vUv;
                varying vec3 vNormalView;
                varying vec3 vViewDir;
                varying vec3 vLocalPos;

                void main() {
                    vUv = uv;
                    vLocalPos = position;
                    vec3 pos = position;

                    // Subtle spiritual energy shimmer along feather tips (uv.y -> 1.0)
                    float tipFactor = pow(clamp(uv.y, 0.0, 1.0), 1.6);
                    float wave = sin(uTime * 3.2 * uFlowSpeed + uv.x * 9.0 + uv.y * 5.0) * 0.032 * tipFactor;
                    pos += normal * wave;

                    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
                    vNormalView = normalize(normalMatrix * normal);
                    vViewDir = normalize(-mvPosition.xyz);
                    gl_Position = projectionMatrix * mvPosition;
                }
            `,
            fragmentShader: `
                uniform float uTime;
                uniform float uGlow;
                uniform float uFlowSpeed;
                uniform float uSumiEnabled;
                uniform vec3 uColorCore;
                uniform vec3 uColorMid;
                uniform vec3 uColorTip;

                varying vec2 vUv;
                varying vec3 vNormalView;
                varying vec3 vViewDir;
                varying vec3 vLocalPos;

                void main() {
                    // Flowing spiritual energy veins along feather length
                    float flow1 = sin(vUv.y * 16.0 - uTime * 3.6 * uFlowSpeed + sin(vUv.x * 10.0) * 1.4) * 0.5 + 0.5;
                    float flow2 = sin(vUv.y * 28.0 - uTime * 5.2 * uFlowSpeed - vUv.x * 14.0) * 0.5 + 0.5;
                    float energyStreaks = smoothstep(0.35, 0.95, flow1 * 0.65 + flow2 * 0.35);

                    // Central feather rachis (quill) luminous line
                    float centerDist = abs(vUv.x - 0.5) * 2.0;
                    float quill = exp(-centerDist * centerDist * 14.0) * (1.0 - vUv.y * 0.55);

                    // Fresnel rim glow so low-poly facets catch spiritual light
                    float ndotv = abs(dot(normalize(vNormalView), normalize(vViewDir)));
                    float fresnel = pow(1.0 - clamp(ndotv, 0.0, 1.0), 1.65);

                    // Base-to-tip celestial palette
                    vec3 baseCol = mix(uColorCore, uColorMid, smoothstep(0.05, 0.62, vUv.y));
                    baseCol = mix(baseCol, uColorTip, smoothstep(0.55, 1.0, vUv.y));

                    vec3 finalCol = baseCol * (0.85 + energyStreaks * 0.65 * uGlow)
                                  + uColorCore * (quill * 0.95 * uGlow + fresnel * 0.55 * uGlow);

                    // Crisp Sumi-e dark indigo-ink edge stroke around silhouette
                    if (uSumiEnabled > 0.5) {
                        float inkEdge = smoothstep(0.34, 0.14, ndotv) * (1.0 - vUv.y * 0.35);
                        finalCol = mix(finalCol, vec3(0.05, 0.10, 0.24), inkEdge * 0.68);
                    }

                    // Translucent feather tip fade for airy spiritual look
                    float edgeFade = smoothstep(1.0, 0.82, centerDist);
                    float tipAlpha = smoothstep(1.0, 0.18, vUv.y);
                    float alpha = clamp((0.36 + quill * 0.42 + energyStreaks * 0.28 + fresnel * 0.32) * edgeFade * (0.42 + 0.58 * tipAlpha), 0.12, 0.96);

                    gl_FragColor = vec4(finalCol, alpha);
                }
            `
        });

        /* =========================================================================
           5. LOW-POLY FLAT-SHADED PBR MATERIALS
           ========================================================================= */
        const toggleableWireMats = [];

        // Brushed White-Silver Celestial Armor Material (Low-Poly Flat Facets)
        const armorSilverMat = new THREE.MeshStandardMaterial({
            map: armorTex.map,
            bumpMap: armorTex.bumpMap,
            bumpScale: 0.025,
            color: 0xf8fafc,
            roughness: 0.26,
            metalness: 0.68,
            flatShading: true
        });
        toggleableWireMats.push(armorSilverMat);

        // Anodized Celestial Light-Blue Trim Material
        const armorBlueMat = new THREE.MeshStandardMaterial({
            map: armorTex.map,
            bumpMap: armorTex.bumpMap,
            bumpScale: 0.02,
            color: 0x38bdf8,
            emissive: 0x0284c7,
            emissiveIntensity: 0.38,
            roughness: 0.24,
            metalness: 0.72,
            flatShading: true
        });
        toggleableWireMats.push(armorBlueMat);

        // Luminous Core Crystal Material
        const armorCoreGlowMat = new THREE.MeshStandardMaterial({
            color: 0xe0f2fe,
            emissive: 0x38bdf8,
            emissiveIntensity: 1.55,
            roughness: 0.12,
            metalness: 0.15,
            flatShading: true
        });
        toggleableWireMats.push(armorCoreGlowMat);

        // Low-Poly Rigged Spiritual Cape Cloth Material (skinning: true + cloth crease normal highlights)
        const capeClothMat = new THREE.MeshStandardMaterial({
            map: capeTex.map,
            bumpMap: capeTex.bumpMap,
            bumpScale: 0.045,
            alphaMap: capeTex.alphaMap,
            alphaTest: 0.08,
            color: 0xffffff,
            emissive: 0x0c4a6e,
            emissiveIntensity: 0.24,
            roughness: 0.48,
            metalness: 0.08,
            transparent: true,
            opacity: 0.94,
            flatShading: true,
            side: THREE.DoubleSide
        });
        // Inject dynamic Sumi-e ink-wash rim & fold-crease shading directly into the cape cloth shader
        capeClothMat.onBeforeCompile = (shader) => {
            shader.uniforms.uSumiEnabled = spiritUniforms.uSumiEnabled;
            shader.fragmentShader = shader.fragmentShader
                .replace(
                    '#include <common>',
                    `#include <common>
                    uniform float uSumiEnabled;`
                )
                .replace(
                    '#include <dithering_fragment>',
                    `if (uSumiEnabled > 0.5) {
                        vec3 viewDirNorm = normalize(vViewPosition);
                        float ndotv = abs(dot(normalize(normal), viewDirNorm));
                        float sumiRim = smoothstep(0.46, 0.14, ndotv);
                        gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.035, 0.055, 0.115), sumiRim * 0.72);
                    }
                    #include <dithering_fragment>`
                );
        };
        toggleableWireMats.push(capeClothMat);

        // Ethereal Astral Orbs / Spheres embedded inside the Cape Fabric
        const iceSphereMat = new THREE.MeshStandardMaterial({
            color: 0xe0f2fe,
            emissive: 0x38bdf8,
            emissiveIntensity: 0.95,
            roughness: 0.14,
            metalness: 0.18,
            transparent: true,
            opacity: 0.84,
            flatShading: true
        });
        const iceCoreMat = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            emissive: 0xbae6fd,
            emissiveIntensity: 2.1,
            roughness: 0.05,
            metalness: 0.05,
            flatShading: true
        });
        toggleableWireMats.push(iceSphereMat, iceCoreMat);
        // Build 5-column x 4-tier Articulated Cape Bone Hierarchy (Root + 20 chain bones = 21 bones)
        const capeBones = [];
        const capeBoneChains = [];
        const capeRootBone = new THREE.Bone();
        capeRootBone.name = 'Cape_Root';
        capeRootBone.position.set(0, 0.10, 0.0);
        capeBones.push(capeRootBone);

        const chainConfigs = [
            { colU: 0.00, xTop: -0.94, zTop:  0.14, len: 3.30 }, // Far-Left Cloak Edge Chain
            { colU: 0.25, xTop: -0.48, zTop: -0.22, len: 3.70 }, // Mid-Left Deep Fold Chain
            { colU: 0.50, xTop:  0.00, zTop: -0.36, len: 3.95 }, // Center Spine Meridian Chain
            { colU: 0.75, xTop:  0.48, zTop: -0.22, len: 3.70 }, // Mid-Right Deep Fold Chain
            { colU: 1.00, xTop:  0.94, zTop:  0.14, len: 3.30 }  // Far-Right Cloak Edge Chain
        ];

        chainConfigs.forEach((cfg, cIdx) => {
            const chain = [];
            let parentBone = capeRootBone;
            const segLen = cfg.len / 4;
            for (let tier = 0; tier < 4; tier++) {
                const b = new THREE.Bone();
                b.name = `Cape_Col${cIdx}_Tier${tier}`;
                if (tier === 0) {
                    b.position.set(cfg.xTop, 0.0, cfg.zTop);
                } else {
                    b.position.set(0, -segLen, -0.14);
                }
                parentBone.add(b);
                capeBones.push(b);
                chain.push(b);
                parentBone = b;
            }
            capeBoneChains.push(chain);
        });

        capeGroup.add(capeRootBone);
        capeRootBone.updateMatrixWorld(true);
        const capeSkeleton = new THREE.Skeleton(capeBones);

        // Create Astral Spheres embedded INSIDE the Cape's cloth folds (never on the Halo)
        const iceSphereNodes = [];

        function createAstralSphereAssembly(radius, withOrbitingWisp = false) {
            const holder = new THREE.Group();
            holder.visible = false; // hide every sphere component, retain the bone attachment
            // Translucent faceted astral aura shell
            const outerIce = new THREE.Mesh(new THREE.IcosahedronGeometry(radius, 1), iceSphereMat);
            // Bright star-like spiritual core inside the sphere
            const innerCore = new THREE.Mesh(new THREE.OctahedronGeometry(radius * 0.46, 0), iceCoreMat);
            // Delicate celestial meridian ring around the astral orb
            const frostBand = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.18, radius * 0.055, 3, 12), armorBlueMat);
            frostBand.rotation.x = Math.PI * 0.38;
            holder.add(outerIce, innerCore, frostBand);

            let shard = null;
            if (withOrbitingWisp) {
                shard = new THREE.Mesh(new THREE.OctahedronGeometry(radius * 0.24, 0), iceCoreMat);
                shard.scale.set(0.75, 1.45, 0.75);
                holder.add(shard);
            }
            return { holder, outerIce, innerCore, frostBand, shard, radius };
        }

        // Embed 18 Astral Spheres directly inside the Cape's 5x4 skeletal grid (upper, mid, lower & hem folds)
        const astralCapeAttachments = [
            // Upper Mantle Constellation (woven into the upper shoulder & back folds)
            { chain: 0, tier: 0, offset: [ 0.06, -0.22, -0.10], r: 0.14, shard: false },
            { chain: 1, tier: 0, offset: [ 0.00, -0.18, -0.16], r: 0.16, shard: true  },
            { chain: 2, tier: 0, offset: [ 0.00, -0.12, -0.20], r: 0.19, shard: true  },
            { chain: 3, tier: 0, offset: [ 0.00, -0.18, -0.16], r: 0.16, shard: false },
            { chain: 4, tier: 0, offset: [-0.06, -0.22, -0.10], r: 0.14, shard: false },

            // Upper-Mid Drape Constellation
            { chain: 1, tier: 1, offset: [-0.05, -0.28, -0.18], r: 0.17, shard: false },
            { chain: 2, tier: 1, offset: [ 0.00, -0.34, -0.22], r: 0.21, shard: true  },
            { chain: 3, tier: 1, offset: [ 0.05, -0.28, -0.18], r: 0.17, shard: false },

            // Lower-Mid Pleat Constellation
            { chain: 0, tier: 2, offset: [ 0.08, -0.32, -0.12], r: 0.15, shard: false },
            { chain: 1, tier: 2, offset: [-0.06, -0.36, -0.20], r: 0.18, shard: true  },
            { chain: 2, tier: 2, offset: [ 0.00, -0.40, -0.24], r: 0.20, shard: true  },
            { chain: 3, tier: 2, offset: [ 0.06, -0.36, -0.20], r: 0.18, shard: false },
            { chain: 4, tier: 2, offset: [-0.08, -0.32, -0.12], r: 0.15, shard: false },

            // Trailing Hem & Swallowtail Astral Orbs
            { chain: 0, tier: 3, offset: [ 0.04, -0.52, -0.12], r: 0.16, shard: true  },
            { chain: 1, tier: 3, offset: [-0.04, -0.64, -0.18], r: 0.17, shard: false },
            { chain: 2, tier: 3, offset: [ 0.00, -0.76, -0.22], r: 0.22, shard: true  },
            { chain: 3, tier: 3, offset: [ 0.04, -0.64, -0.18], r: 0.17, shard: false },
            { chain: 4, tier: 3, offset: [-0.04, -0.52, -0.12], r: 0.16, shard: true  }
        ];

        astralCapeAttachments.forEach((att, idx) => {
            const bone = capeBoneChains[att.chain][att.tier];
            const astralObj = createAstralSphereAssembly(att.r, att.shard);
            astralObj.holder.position.set(att.offset[0], att.offset[1], att.offset[2]);
            bone.add(astralObj.holder);
            iceSphereNodes.push({
                ...astralObj,
                basePos: astralObj.holder.position.clone(),
                phase: idx * 0.72,
                tier: att.tier
            });
        });

        function createHexClasp(scale = 1.0) {
            const grp = new THREE.Group();
            const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.10, 6, 1), armorSilverMat);
            plate.rotation.x = Math.PI * 0.5;
            const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.10, 0), armorCoreGlowMat);
            gem.scale.set(1.0, 1.35, 0.65);
            gem.position.z = 0.06;
            grp.add(plate, gem);
            grp.scale.setScalar(scale);
            return grp;
        }

        // Sculpted Cloth Cape Mesh Generator: builds natural open-front shoulder drape,
        // deep vertical fabric pleats/creases, gravity catenary sag, and flared swallowtail hem
        // (eliminating any stiff cylindrical tube look!)
        function createSkinnedLowPolyMantleMesh(segsX, segsY, length, topHalfW, botHalfW, pleatDepth, splitDepth, zStart, zEnd, mat) {
            const geom = new THREE.PlaneGeometry(1.0, 1.0, segsX, segsY);
            const pos = geom.attributes.position;
            const skinIndices = [];
            const skinWeights = [];

            for (let i = 0; i < pos.count; i++) {
                const u = pos.getX(i) + 0.5;
                const v = pos.getY(i) + 0.5;
                const drop = 1.0 - v;            // 0 at shoulders, 1 at trailing hem
                const c = (u - 0.5) * 2.0;       // -1 (left edge) to +1 (right edge)
                const absC = Math.abs(c);

                // Flare outward from shoulders into a wide, flowing cloak silhouette
                const flareCurve = Math.pow(drop, 0.76);
                const halfW = lerp(topHalfW, botHalfW, flareCurve);

                // Open-front shoulder cowl curvature at top, flattening into broad billowing cloth below
                const shoulderWrap = Math.cos(c * Math.PI * 0.48) * (1.0 - drop * 0.65);

                // Multi-frequency vertical cloth folds & sharp low-poly creases so it reads unmistakably as draped fabric
                const primaryPleats = Math.cos(c * Math.PI * 5.0) * pleatDepth * smoothstep(0.04, 0.45, drop);
                const secondaryCreases = Math.sin(c * Math.PI * 9.0 + drop * 2.2) * (pleatDepth * 0.42) * smoothstep(0.12, 0.75, drop);
                const lateralPinch = -Math.abs(Math.cos(c * Math.PI * 5.0)) * 0.055 * smoothstep(0.08, 0.65, drop) * Math.sign(c);

                // Pointed swallowtail & scalloped bottom hem
                const tailWave = Math.cos(c * Math.PI * 2.0) * 0.5 + 0.5;
                const centerTrain = (1.0 - absC) * 0.36;
                const tailExtend = (tailWave * splitDepth + centerTrain) * Math.pow(drop, 1.35);

                // Natural cloth gravity drape & backward sweep
                const x = c * halfW + lateralPinch;
                const y = 0.10 - drop * (length + tailExtend) + Math.abs(Math.cos(c * Math.PI * 5.0)) * 0.035 * drop;
                const z = lerp(zStart - shoulderWrap * 0.42, zEnd - shoulderWrap * 0.25, Math.pow(drop, 0.68))
                        + primaryPleats
                        + secondaryCreases
                        - Math.pow(drop, 1.45) * 0.38;

                pos.setXYZ(i, x, y, z);

                const colF = clamp(u * 4.0, 0, 3.999);
                const c0 = Math.floor(colF);
                const c1 = Math.min(4, c0 + 1);
                const wc = colF - c0;

                const tierF = clamp(drop * 3.0, 0, 2.999);
                const t0 = Math.floor(tierF);
                const t1 = Math.min(3, t0 + 1);
                const wt = tierF - t0;

                const b00 = 1 + c0 * 4 + t0;
                const b10 = 1 + c1 * 4 + t0;
                const b01 = 1 + c0 * 4 + t1;
                const b11 = 1 + c1 * 4 + t1;

                const w00 = (1 - wc) * (1 - wt);
                const w10 = wc * (1 - wt);
                const w01 = (1 - wc) * wt;
                const w11 = wc * wt;

                skinIndices.push(b00, b10, b01, b11);
                skinWeights.push(w00, w10, w01, w11);
            }

            geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
            geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
            geom.computeVertexNormals();

            const skinnedMesh = new THREE.SkinnedMesh(geom, mat);
            capeGroup.add(skinnedMesh);
            capeGroup.updateMatrixWorld(true);
            skinnedMesh.bind(capeSkeleton);
            skinnedMesh.frustumCulled=false;
            return skinnedMesh;
        }

        (function buildSpiritualCape() {
            // 1. Sculpted Open-Front V-Notched Cleric Mantle Collar (replaces stiff closed cylinder!)
            const collarSegs = 12;
            const collarGeo = new THREE.CylinderGeometry(0.94, 0.84, 0.46, collarSegs, 2, true, Math.PI * 0.56, Math.PI * 0.88);
            const cPos = collarGeo.attributes.position;
            for (let i = 0; i < cPos.count; i++) {
                const vx = cPos.getX(i), vy = cPos.getY(i), vz = cPos.getZ(i);
                const backFactor = clamp(-vz / 0.94, 0, 1);
                const sideFactor = clamp(Math.abs(vx) / 0.94, 0, 1);
                // Swept-back cleric cowl flare with folded cloth crease in the back
                const flare = vy > 0 ? 1.24 : 0.96;
                const crestLift = vy > 0 ? (backFactor * 0.32 - sideFactor * 0.14) : 0;
                const backFold = Math.cos(vx * 5.2) * 0.045 * backFactor;
                cPos.setXYZ(i, vx * flare, vy + crestLift, vz * flare + backFold);
            }
            collarGeo.computeVertexNormals();
            const collarMat = armorSilverMat.clone();
            collarMat.side = THREE.DoubleSide;
            toggleableWireMats.push(collarMat);
            const standingCollar = new THREE.Mesh(collarGeo, collarMat);
            standingCollar.position.set(0, 0.24, 0.04);
            standingCollar.rotation.x = -0.14;
            capeGroup.add(standingCollar);

            // Anodized Light-Blue Rim Trim along the open-back cleric cowl
            const rimCurve = new THREE.CatmullRomCurve3([
                new THREE.Vector3(-0.96, 0.24, 0.16),
                new THREE.Vector3(-0.74, 0.52, -0.46),
                new THREE.Vector3(0.0, 0.78, -0.96),
                new THREE.Vector3(0.74, 0.52, -0.46),
                new THREE.Vector3(0.96, 0.24, 0.16)
            ]);
            capeGroup.add(new THREE.Mesh(new THREE.TubeGeometry(rimCurve, 12, 0.032, 4, false), armorBlueMat));

            // 2. Layered Low-Poly Armored Shoulder Pauldrons, Clasps & Diamond Chest Pendant
            [-1, 1].forEach(side => {
                const clasp = createHexClasp(1.12);
                clasp.position.set(side * 0.92, 0.04, 0.34);
                clasp.rotation.y = side * 0.44;
                capeGroup.add(clasp);

                for (let p = 0; p < 3; p++) {
                    const plate = new THREE.Mesh(
                        new THREE.ConeGeometry(0.30 - p * 0.05, 0.74 - p * 0.10, 4),
                        p === 1 ? armorBlueMat : armorSilverMat
                    );
                    plate.scale.set(1.22, 1.0, 0.40);
                    plate.position.set(side * (1.06 + p * 0.15), 0.12 - p * 0.18, 0.02 - p * 0.08);
                    plate.rotation.set(0.18, side * (0.28 + p * 0.08), side * (-1.12 - p * 0.14));
                    capeGroup.add(plate);
                }
            });

            // Angular V-Draped Chest Chain + Central Glowing Diamond Pendant
            const chainCurve = new THREE.CatmullRomCurve3([
                new THREE.Vector3(-0.88, 0.02, 0.36),
                new THREE.Vector3(0.0, -0.32, 0.58),
                new THREE.Vector3(0.88, 0.02, 0.36)
            ]);
            capeGroup.add(new THREE.Mesh(new THREE.TubeGeometry(chainCurve, 8, 0.022, 4, false), armorBlueMat));
            const pendant = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), armorCoreGlowMat);
            pendant.scale.set(0.85, 1.45, 0.55);
            pendant.position.set(0, -0.36, 0.60);
            capeGroup.add(pendant);

            // 3. Single Unified Sweeping Low-Poly Skinned Creased Cloth Mantle
            //    (Attached cleanly to capeGroup where capeRootBone lives so all bones drive this one unified cape)
            const mainMantle = createSkinnedLowPolyMantleMesh(
                22, 16, 3.76, 1.02, 2.26, 0.24, 0.58, 0.14, -0.96, capeClothMat
            );
            // Already attached before binding.

            // Cache rest positions & vertex drop factors so the entire cloth below the neckline waves & billows visibly
            mainMantle.userData.basePos = new Float32Array(mainMantle.geometry.attributes.position.array);
            mainMantle.userData.uvArr = new Float32Array(mainMantle.geometry.attributes.uv.array);
            mainMantleRef = mainMantle;

            // 4. Twin Tapered Silk Shoulder Streamers attached to outer shoulder bones
            streamers = [];
            [-1, 1].forEach((side, idx) => {
                const ribGeom = new THREE.PlaneGeometry(0.24, 3.05, 2, 8);
                ribGeom.translate(0, -1.525, 0);
                const rPos = ribGeom.attributes.position;
                for (let k = 0; k < rPos.count; k++) {
                    const y = rPos.getY(k);
                    const drop = clamp(-y / 3.05, 0, 1);
                    const rx = rPos.getX(k) * (1.0 - drop * 0.72);
                    const fold = Math.abs(rPos.getX(k)) * 0.18;
                    rPos.setXYZ(k, rx + side * Math.sin(drop * 3.6) * 0.24, y, -drop * 0.64 + Math.cos(drop * 4.0) * 0.11 + fold);
                }
                ribGeom.computeVertexNormals();
                const streamer = new THREE.Mesh(ribGeom, capeClothMat);
                streamer.position.set(side * 0.16, -0.02, 0.0);
                streamer.userData.basePos = new Float32Array(ribGeom.attributes.position.array);
                streamer.userData.side = side;
                const anchorBone = capeBoneChains[idx === 0 ? 0 : 4][0];
                anchorBone.add(streamer);
                streamers.push(streamer);
            });
        })();
        const haloWingPivots = [];
        const haloOrbitDiamonds = [];
        let innerHaloRing, outerHaloRing, haloCrownCore;

        function createLowPolySpiritualFeather(length, width, arch) {
            const geom = new THREE.PlaneGeometry(width, length, 2, 4);
            geom.translate(0, length * 0.5, 0);

            const pos = geom.attributes.position;
            for (let i = 0; i < pos.count; i++) {
                const x = pos.getX(i);
                const y = pos.getY(i);
                const t = clamp(y / length, 0, 1);

                const taper = Math.sin(Math.pow(t, 0.68) * Math.PI);
                const newX = x * (0.28 + taper * 0.92);
                const ridge = (1.0 - Math.abs(x) / (width * 0.5 + 1e-4)) * 0.048 * (1.0 - t * 0.5);
                const zCurve = -Math.pow(t, 1.85) * arch + ridge;

                pos.setXYZ(i, newX, y, zCurve);
            }
            geom.computeVertexNormals();
            return new THREE.Mesh(geom, spiritEnergyMat);
        }

        (function buildDetachedWingedHalo() {
            // 1. Central Faceted Celestial Crown Core & Sunburst Rings
            haloCrownCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), armorCoreGlowMat);
            haloCrownCore.scale.set(0.85, 1.45, 0.65);
            haloGroup.add(haloCrownCore);

            const innerGeo = new THREE.TorusGeometry(0.68, 0.042, 4, 12);
            innerHaloRing = new THREE.Mesh(innerGeo, armorSilverMat);
            haloGroup.add(innerHaloRing);

            const outerGeo = new THREE.TorusGeometry(0.94, 0.028, 4, 16);
            outerHaloRing = new THREE.Mesh(outerGeo, armorBlueMat);
            outerHaloRing.position.z = -0.05;
            haloGroup.add(outerHaloRing);

            // Radiant Low-Poly Sunburst Spikes around the Halo Perimeter
            const spikeCount = 12;
            for (let s = 0; s < spikeCount; s++) {
                const angle = (s / spikeCount) * Math.PI * 2;
                const isMajor = s % 3 === 0;
                const spikeLen = isMajor ? 0.42 : 0.24;
                const spikeRad = isMajor ? 0.055 : 0.036;
                const spike = new THREE.Mesh(
                    new THREE.ConeGeometry(spikeRad, spikeLen, 4),
                    isMajor ? armorSilverMat : armorBlueMat
                );
                const dist = 0.96 + spikeLen * 0.45;
                spike.position.set(Math.cos(angle) * dist, Math.sin(angle) * dist, -0.04);
                spike.rotation.z = angle - Math.PI * 0.5;
                haloGroup.add(spike);
            }

            // Orbiting Crystalline Halo Diamonds
            for (let d = 0; d < 6; d++) {
                const dia = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), armorCoreGlowMat);
                dia.scale.set(0.75, 1.45, 0.75);
                haloGroup.add(dia);
                haloOrbitDiamonds.push({ mesh: dia, angle: (d / 6) * Math.PI * 2, radius: 1.24 });
            }

            // 2. Twin Low-Poly Seraphic Energy Wings Mounted to the Floating Halo
            [-1, 1].forEach(side => {
                const wingRoot = new THREE.Group();
                wingRoot.position.set(side * 0.86, 0.05, -0.04);
                haloGroup.add(wingRoot);

                // Faceted Armored Wing Pinion Crest
                const crest = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.82, 4), armorSilverMat);
                crest.scale.set(1.1, 1.0, 0.45);
                crest.position.set(side * 0.36, 0.24, 0.02);
                crest.rotation.z = side * -1.08;
                wingRoot.add(crest);

                const crestTrim = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.62, 4), armorBlueMat);
                crestTrim.position.set(side * 0.28, 0.08, 0.04);
                crestTrim.rotation.z = side * -1.28;
                wingRoot.add(crestTrim);

                // Primary Sweeping Low-Poly Energy Feathers (7 blades per wing)
                const primaryCount = 7;
                for (let f = 0; f < primaryCount; f++) {
                    const t = f / (primaryCount - 1);
                    const fLen = lerp(1.95, 0.82, Math.pow(t, 0.9));
                    const fWid = lerp(0.38, 0.22, t);
                    const feather = createLowPolySpiritualFeather(fLen, fWid, 0.22);

                    feather.position.set(side * (0.14 + t * 0.24), lerp(0.26, -0.34, t), -t * 0.06);
                    feather.rotation.z = side * lerp(-0.92, -2.35, t);
                    feather.rotation.y = side * lerp(0.18, -0.22, t);
                    wingRoot.add(feather);
                }

                // Secondary Inner Energy Feathers (5 layered blades)
                const secCount = 5;
                for (let f = 0; f < secCount; f++) {
                    const t = f / (secCount - 1);
                    const fLen = lerp(1.22, 0.56, t);
                    const fWid = lerp(0.30, 0.18, t);
                    const feather = createLowPolySpiritualFeather(fLen, fWid, 0.14);

                    feather.position.set(side * (0.10 + t * 0.18), lerp(0.14, -0.28, t), 0.05 - t * 0.03);
                    feather.rotation.z = side * lerp(-1.05, -2.48, t);
                    feather.rotation.y = side * 0.12;
                    wingRoot.add(feather);
                }

                haloWingPivots.push({ pivot: wingRoot, side });
            });
        })();
 const meshes=new Set(),geometries=new Set(),ownedMaterials=new Set();
 for(const group of [capeGroup,haloGroup]) group.traverse(n=>{
   n.userData.cosmetic=true;
   if(n.isMesh){meshes.add(n);geometries.add(n.geometry);ownedMaterials.add(n.material);n.castShadow=false;n.receiveShadow=false;}
 });
 // Preserve authored skinned mantle, streamers and 18 bone-parented orb assemblies.
 // Collision is applied by the equipment runtime after these authored animations.
 return {group:capeGroup,halo:haloGroup,skeleton:capeSkeleton,cloth:[mainMantleRef,...streamers],orbs:iceSphereNodes,
 animate(dt,elapsed,{speed=0,flight=false,motion={x:0,y:0,z:0,turn:0}}={}){
   const activeAnim=flight?'flight':speed>5?'surge':'hover';
   const motionFactor=clamp(speed/7,0,1);
   const sideTrail=clamp(-motion.x*.035-motion.turn*.035,-.34,.34);
   const verticalTrail=clamp(motion.y*.012,-.07,.07);
   const playerStrideX=Math.sin(elapsed*1.45)*.055*Math.min(1,speed/3);
   const flapAmp=1;
   spiritUniforms.uTime.value=elapsed;
            // Articulated Cape Skeleton Physics (drives both the creased SkinnedMesh cloth AND embedded Astral Spheres!)
            const flowSpd = spiritUniforms.uFlowSpeed.value;
            const billowAmp = spiritUniforms.uBillow.value;
            const backwardTrail = clamp(.035+Math.max(0,motion.z)*.038+verticalTrail,.015,.38);
            const windScale=.32+.68*motionFactor;

            for (let c = 0; c < capeBoneChains.length; c++) {
                const colOffset = (c - 2) * 0.62;
                const edgeFlare = Math.abs(c - 2) * 0.04;
                const chain = capeBoneChains[c];
                for (let t = 0; t < chain.length; t++) {
                    const bone = chain[t];
                    if(t===0){bone.rotation.set(0,0,0);continue;} // sewn shoulder seam
                    const flex = t * 0.28 * billowAmp * windScale;
                    const wavePhase = elapsed * 2.5 * flowSpd - t * 0.92 + colOffset;
                    bone.rotation.x = backwardTrail * (0.35 + t * 0.16) + Math.sin(wavePhase) * 0.10 * flex;
                    bone.rotation.z = Math.cos(wavePhase * 0.88) * 0.075 * flex - playerStrideX * 0.18 + sideTrail*(.25+t*.16) + Math.sign(c - 2) * edgeFlare * Math.sin(wavePhase)*windScale;
                    bone.rotation.y = Math.sin(wavePhase * 0.72) * 0.065 * flex;
                }
            }
            capeRootBone.updateMatrixWorld(true);

            // Real-time cloth wave & billow deformation across the entire cape below the neckline
            const mantleMesh = mainMantleRef;
            if (mantleMesh && mantleMesh.userData.basePos) {
                const posAttr = mantleMesh.geometry.attributes.position;
                const basePos = mantleMesh.userData.basePos;
                const uvArr = mantleMesh.userData.uvArr;
                const vCount = posAttr.count;

                for (let i = 0; i < vCount; i++) {
                    const u = uvArr[i * 2];
                    const v = uvArr[i * 2 + 1];
                    const drop = 1.0 - v; // 0.0 at neckline, 1.0 at bottom hem

                    // Pin top neckline row (drop <= 0.02) to collar, animate everything below smoothly
                    const clothFlex = smoothstep(0.02, 0.22, drop) * Math.pow(drop, 0.85);
                    const c = (u - 0.5) * 2.0;

                    const bx = basePos[i * 3];
                    const by = basePos[i * 3 + 1];
                    const bz = basePos[i * 3 + 2];

                    // Traveling wind billows down the length & across the pleats
                    const primaryBillow = Math.sin(elapsed * 2.8 * flowSpd - drop * 5.2 + c * 2.4) * 0.28 * billowAmp * clothFlex;
                    const crossRipple = Math.cos(elapsed * 3.6 * flowSpd - drop * 7.5 - Math.abs(c) * 3.8) * 0.11 * billowAmp * clothFlex;
                    const sideSway = Math.sin(elapsed * 2.1 * flowSpd - drop * 3.4) * 0.22 * billowAmp * clothFlex;
                    const windLift = (Math.sin(elapsed * 2.4 * flowSpd - drop * 4.0) * 0.5 + 0.5) * 0.14 * billowAmp * clothFlex;

                    posAttr.setXYZ(
                        i,
                        bx + (sideSway + Math.sign(c) * crossRipple * 0.35)*windScale + sideTrail*clothFlex,
                        by + windLift*windScale,
                        bz + (primaryBillow + crossRipple)*windScale - backwardTrail * 0.65 * clothFlex
                    );
                }
                posAttr.needsUpdate = true;
                mantleMesh.geometry.computeVertexNormals();
            }

            // Animate twin shoulder silk streamers below the neckline as well
            if (streamers) {
                streamers.forEach((streamer, sIdx) => {
                    const sAttr = streamer.geometry.attributes.position;
                    const sBase = streamer.userData.basePos;
                    const side = streamer.userData.side;
                    for (let k = 0; k < sAttr.count; k++) {
                        const bx = sBase[k * 3];
                        const by = sBase[k * 3 + 1];
                        const bz = sBase[k * 3 + 2];
                        const drop = clamp(-by / 3.05, 0, 1);
                        const flex = smoothstep(0.03, 0.25, drop);
                        const phase = elapsed * 3.1 * flowSpd - drop * 5.8 + sIdx * 1.4;
                        sAttr.setXYZ(
                            k,
                            bx + Math.sin(phase) * 0.24 * billowAmp * flex*windScale + side * 0.08 * flex + sideTrail*flex,
                            by + Math.cos(phase * 1.2) * 0.06 * billowAmp * flex*windScale,
                            bz + Math.cos(phase) * 0.26 * billowAmp * flex*windScale - backwardTrail * 0.55 * flex
                        );
                    }
                    sAttr.needsUpdate = true;
                    streamer.geometry.computeVertexNormals();
                });
            }

            // Animate the Astral Spheres embedded inside the moving Cape fabric
            for (let i = 0; i < iceSphereNodes.length; i++) {
                const astral = iceSphereNodes[i];
                astral.outerIce.rotation.y += dt * (0.95 + astral.tier * 0.25);
                astral.outerIce.rotation.x += dt * 0.48;
                astral.frostBand.rotation.z -= dt * 1.45;
                // Gentle spiritual breathing within the cape's fold while staying anchored to the moving cleric bone
                const breath = Math.sin(elapsed * 2.4 + astral.phase) * 0.025;
                astral.holder.position.set(
                    astral.basePos.x,
                    astral.basePos.y + breath,
                    astral.basePos.z + Math.cos(elapsed * 2.0 + astral.phase) * 0.02
                );
                const pulse = 0.92 + Math.sin(elapsed * 3.2 + astral.phase) * 0.14;
                astral.innerCore.scale.setScalar(pulse);
                if (astral.shard) {
                    const orbA = elapsed * 2.6 + astral.phase;
                    const orbR = astral.radius * 1.62;
                    astral.shard.position.set(Math.cos(orbA) * orbR, Math.sin(orbA * 1.5) * 0.07, Math.sin(orbA) * orbR);
                    astral.shard.rotation.y = -orbA;
                }
            }
            haloGroup.rotation.z = Math.sin(elapsed * 0.95) * 0.035;

            // Halo Wing Flapping
            const wingFreq = activeAnim === 'flight' ? 3.8 : (activeAnim === 'surge' ? 2.6 : 1.65);
            const wingAngle = Math.sin(elapsed * wingFreq) * 0.18 * flapAmp;
            haloWingPivots.forEach(w => {
                w.pivot.rotation.y = w.side * (0.14 + wingAngle);
                w.pivot.rotation.z = w.side * (wingAngle * 0.35);
            });

            // Halo Ring Counter-Rotation & Orbiting Diamonds
            if (innerHaloRing && outerHaloRing && haloCrownCore) {
                innerHaloRing.rotation.z = elapsed * 0.45;
                outerHaloRing.rotation.z = -elapsed * 0.32;
                haloCrownCore.rotation.y = elapsed * 1.6;
                const pulse = 1.0 + Math.sin(elapsed * 3.5) * 0.12;
                haloCrownCore.scale.set(0.85 * pulse, 1.45 * pulse, 0.65 * pulse);
            }

            haloOrbitDiamonds.forEach((d, idx) => {
                const a = d.angle + elapsed * 0.95;
                d.mesh.position.set(Math.cos(a) * d.radius, Math.sin(a) * d.radius, Math.sin(elapsed * 2.5 + idx) * 0.08);
                d.mesh.rotation.z = a - Math.PI * 0.5;
                d.mesh.rotation.y = elapsed * 2.0 + idx;
            });
 },dispose(){
   capeGroup.removeFromParent();haloGroup.removeFromParent();
   capeSkeleton.dispose();
   geometries.forEach(g=>g.dispose());ownedMaterials.forEach(m=>m.dispose());
   for(const texture of new Set([...Object.values(capeTex),...Object.values(armorTex)]))texture.dispose();
 }};
}
