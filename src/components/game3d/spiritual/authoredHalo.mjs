// Direct extraction from the owner-supplied halo.html. Geometry, GLSL, colors,
// particle counts and animation equations retained. Only the showcase's browser UI,
// separate renderer, orbit inputs and requestAnimationFrame are excluded.
import * as THREE from 'three';
import {bindAuthoredShaderSpace,disposeAuthoredObjects} from './authoredShaderSpace.mjs';
export function createAuthoredHalo() {
        const scene = new THREE.Group();
        let haloGroup, mainBrushMat, innerFilamentMat, auraGlowMat, dustPoints;
        let keyLight, rimLight, corePointLight;

        const state = {
            powerIntensity: 1.35,
            inkTurbulence: 1.10,
            lightingStrength: 1.40,
            surgePulse: 0.0,
            rotX: 0.22,
            rotY: 0.0,
            targetRotX: 0.22,
            targetRotY: 0.0,
            zoom: 11.5,
            targetZoom: 11.5,
            isDragging: false,
            lastX: 0,
            lastY: 0,
            mouseNDC: new THREE.Vector2(0, 0)
        };

        const noiseGLSL = `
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
        `;

        function createHaloMaterials() {
            // 1. Primary Sumi-e Calligraphic Enso Ring Material (Dry-brush bristles + molten gold power veins)
            mainBrushMat = new THREE.ShaderMaterial({
                transparent: true,
                depthWrite: false,
                side: THREE.DoubleSide,
                blending: THREE.NormalBlending,
                uniforms: {
                    uTime: { value: 0 },
                    uPower: { value: state.powerIntensity },
                    uTurbulence: { value: state.inkTurbulence },
                    uLighting: { value: state.lightingStrength },
                    uSurge: { value: 0 },
                    uLightDir: { value: new THREE.Vector3(0.6, 0.85, 0.7).normalize() }
                },
                vertexShader: `
                    ${noiseGLSL}
                    uniform float uTime;
                    uniform float uPower;
                    uniform float uTurbulence;
                    uniform float uSurge;
                    varying vec2 vUv;
                    varying vec3 vNormalW;
                    varying vec3 vPosW;
                    varying float vDisp;

                    void main() {
                        vUv = uv;
                        float angle = uv.x * 6.2831853;
                        // Calligraphic taper: thick heavy ink pool on one side, dry flying-white tail on the other
                        float taper = 0.55 + 0.65 * sin(angle * 0.5 + 0.4) + 0.25 * cos(angle * 2.0 - uTime * 1.1);
                        float turb = fbm(vec3(cos(angle) * 2.2, sin(angle) * 2.2, uTime * 0.55)) * 2.0 - 1.0;
                        float surgeWave = sin(angle * 6.0 - uTime * 8.0) * uSurge * 0.45;

                        vec3 displaced = position + normal * (turb * 0.26 * uTurbulence * taper + surgeWave);
                        vDisp = turb;

                        vec4 worldPos = modelMatrix * vec4(displaced, 1.0);
                        vPosW = worldPos.xyz;
                        vNormalW = normalize(mat3(modelMatrix) * normal);
                        gl_Position = projectionMatrix * viewMatrix * worldPos;
                    }
                `,
                fragmentShader: `
                    ${noiseGLSL}
                    uniform float uTime;
                    uniform float uPower;
                    uniform float uTurbulence;
                    uniform float uLighting;
                    uniform float uSurge;
                    uniform vec3 uLightDir;
                    varying vec2 vUv;
                    varying vec3 vNormalW;
                    varying vec3 vPosW;
                    varying float vDisp;

                    void main() {
                        float angle = vUv.x * 6.2831853;

                        // Sumi-e horsehair brush bristle streaks along the ring circumference
                        float bristleCoord = vUv.y * 42.0 + fbm(vec3(vUv.x * 14.0, vUv.y * 6.0, uTime * 0.25)) * 4.5 * uTurbulence;
                        float bristles = noise3D(vec3(vUv.x * 9.0, bristleCoord, uTime * 0.18));

                        // Flying-white (hihaku) dry-brush breakaway near the calligraphic tail
                        float strokeEnvelope = smoothstep(0.02, 0.16, vUv.x) * (1.0 - smoothstep(0.84, 0.995, vUv.x));
                        float dryBrushMask = smoothstep(0.24 - strokeEnvelope * 0.18, 0.72, bristles + strokeEnvelope * 0.35);

                        // Edge ink bleed (nijimi)
                        float edgeFade = sin(vUv.y * 3.14159265);
                        float inkAlpha = clamp(dryBrushMask * pow(edgeFade, 0.65) * 1.35, 0.0, 1.0);

                        // Abstract internal power veins (radiant celestial gold & electric ivory lightning)
                        float veinNoise = abs(fbm(vec3(vUv.x * 16.0 - uTime * 1.4, vUv.y * 8.0, uTime * 0.9)) - 0.5);
                        float powerVeins = smoothstep(0.085, 0.008, veinNoise) * uPower;
                        float surgePulse = (0.5 + 0.5 * sin(angle * 3.0 - uTime * 6.0)) * uSurge;

                        // Directional + Fresnel Rim Lighting
                        vec3 N = normalize(vNormalW);
                        vec3 V = normalize(cameraPosition - vPosW);
                        float diff = max(dot(N, uLightDir), 0.0) * 0.75 + 0.25;
                        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.4);

                        // Deep Sumi-e Charcoal-Indigo Ink vs Luminous Celestial Power Gold
                        vec3 sumiInk = mix(vec3(0.04, 0.045, 0.06), vec3(0.16, 0.18, 0.23), bristles * diff);
                        vec3 powerGold = vec3(1.0, 0.84, 0.48) * (1.35 * uPower + surgePulse * 1.8);
                        vec3 rimGlow = vec3(0.92, 0.96, 1.0) * fresnel * 0.95 * uLighting;

                        vec3 finalColor = sumiInk + powerVeins * powerGold + rimGlow + (fresnel * powerGold * 0.55);
                        float finalAlpha = clamp(inkAlpha + powerVeins * 0.45 * edgeFade, 0.0, 0.96);

                        if (finalAlpha < 0.015) discard;
                        gl_FragColor = vec4(finalColor, finalAlpha);
                    }
                `
            });

            // 2. Additive Abstract Power Filaments (High-energy calligraphic arcs orbiting the ink ring)
            innerFilamentMat = new THREE.ShaderMaterial({
                transparent: true,
                depthWrite: false,
                blending: THREE.AdditiveBlending,
                side: THREE.DoubleSide,
                uniforms: {
                    uTime: { value: 0 },
                    uPower: { value: state.powerIntensity },
                    uSurge: { value: 0 }
                },
                vertexShader: `
                    uniform float uTime;
                    uniform float uPower;
                    varying vec2 vUv;
                    void main() {
                        vUv = uv;
                        float a = uv.x * 6.2831853;
                        vec3 pos = position;
                        pos.y += sin(a * 5.0 + uTime * 2.6) * 0.14 * uPower;
                        pos.x += cos(a * 3.0 - uTime * 1.9) * 0.10 * uPower;
                        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
                    }
                `,
                fragmentShader: `
                    ${noiseGLSL}
                    uniform float uTime;
                    uniform float uPower;
                    uniform float uSurge;
                    varying vec2 vUv;
                    void main() {
                        float streak = noise3D(vec3(vUv.x * 18.0 - uTime * 2.8, vUv.y * 10.0, uTime * 0.8));
                        float core = pow(sin(vUv.y * 3.14159265), 2.2);
                        float intensity = smoothstep(0.42, 0.92, streak) * core * (0.65 * uPower + uSurge * 1.2);
                        vec3 col = mix(vec3(0.45, 0.72, 1.0), vec3(1.0, 0.86, 0.52), streak);
                        gl_FragColor = vec4(col * intensity * 1.5, clamp(intensity, 0.0, 1.0));
                    }
                `
            });

            // 3. Translucent Volumetric Halo Corona Plane (Soft atmospheric power bloom)
            auraGlowMat = new THREE.ShaderMaterial({
                transparent: true,
                depthWrite: false,
                blending: THREE.AdditiveBlending,
                side: THREE.DoubleSide,
                uniforms: {
                    uTime: { value: 0 },
                    uPower: { value: state.powerIntensity },
                    uLighting: { value: state.lightingStrength },
                    uSurge: { value: 0 }
                },
                vertexShader: `
                    varying vec2 vUv;
                    void main() {
                        vUv = uv * 2.0 - 1.0;
                        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                    }
                `,
                fragmentShader: `
                    ${noiseGLSL}
                    uniform float uTime;
                    uniform float uPower;
                    uniform float uLighting;
                    uniform float uSurge;
                    varying vec2 vUv;
                    void main() {
                        float r = length(vUv);
                        float ang = atan(vUv.y, vUv.x);
                        // Ring distance centered around radius 0.54
                        float ringDist = abs(r - 0.54);
                        float rays = 0.7 + 0.3 * sin(ang * 12.0 + uTime * 1.4) * cos(ang * 7.0 - uTime * 0.9);
                        float turb = fbm(vec3(cos(ang) * 3.0, sin(ang) * 3.0, uTime * 0.4));

                        float glow = exp(-ringDist * (11.5 - uPower * 1.8)) * rays * (0.55 + turb * 0.65);
                        glow *= smoothstep(1.0, 0.62, r) * (0.48 * uLighting + uSurge * 0.65);

                        vec3 col = mix(vec3(0.32, 0.48, 0.78), vec3(1.0, 0.85, 0.54), 0.65 + 0.35 * turb);
                        gl_FragColor = vec4(col * glow, clamp(glow, 0.0, 0.85));
                    }
                `
            });
        }

        function buildSumieHalo() {
            createHaloMaterials();
            haloGroup = new THREE.Group();
            scene.add(haloGroup);

            // 1. Primary Heavy Calligraphic Sumi-e Brush Ring
            const mainGeo = new THREE.TorusGeometry(3.4, 0.46, 48, 220);
            const mainRing = new THREE.Mesh(mainGeo, mainBrushMat);
            haloGroup.add(mainRing);

            // 2. Secondary Counter-Rotated Dry-Brush Ink Ring (Abstract architectural layering)
            const subGeo = new THREE.TorusGeometry(3.62, 0.22, 32, 180);
            const subRing = new THREE.Mesh(subGeo, mainBrushMat);
            subRing.rotation.set(0.16, 0.24, 1.9);
            haloGroup.add(subRing);

            // 3. Twin Abstract Power Energy Filaments
            const fil1 = new THREE.Mesh(new THREE.TorusGeometry(3.15, 0.14, 24, 180), innerFilamentMat);
            fil1.rotation.set(-0.14, 0.12, 0.7);
            haloGroup.add(fil1);

            const fil2 = new THREE.Mesh(new THREE.TorusGeometry(3.85, 0.11, 24, 180), innerFilamentMat);
            fil2.rotation.set(0.18, -0.18, 2.4);
            haloGroup.add(fil2);

            // 4. Translucent Volumetric Light Corona Disc
            const corona = new THREE.Mesh(new THREE.PlaneGeometry(12.6, 12.6), auraGlowMat);
            haloGroup.add(corona);

            // 5. Sumi-e Ink Splatter & Celestial Ember Particles
            const count = 420;
            const pGeo = new THREE.BufferGeometry();
            const positions = new Float32Array(count * 3);
            const colors = new Float32Array(count * 3);
            const sizes = new Float32Array(count);

            for (let i = 0; i < count; i++) {
                const a = Math.random() * Math.PI * 2;
                const rad = 2.6 + Math.random() * 2.5;
                const spreadZ = (Math.random() - 0.5) * 1.6;
                positions[i * 3] = Math.cos(a) * rad;
                positions[i * 3 + 1] = Math.sin(a) * rad;
                positions[i * 3 + 2] = spreadZ;

                // Mix dark Sumi-e ink droplets and luminous gold sparks
                const isGold = Math.random() > 0.42;
                if (isGold) {
                    colors[i * 3] = 1.0;
                    colors[i * 3 + 1] = 0.84;
                    colors[i * 3 + 2] = 0.48;
                } else {
                    colors[i * 3] = 0.08;
                    colors[i * 3 + 1] = 0.09;
                    colors[i * 3 + 2] = 0.12;
                }
                sizes[i] = 0.06 + Math.random() * 0.12;
            }
            pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
            pGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

            const pMat = new THREE.PointsMaterial({
                size: 0.11,
                vertexColors: true,
                transparent: true,
                opacity: 0.82,
                depthWrite: false
            });
            dustPoints = new THREE.Points(pGeo, pMat);
            haloGroup.add(dustPoints);

            // 6. Scene Lighting Rig (Key, Rim & Core Power Light)
            keyLight = new THREE.DirectionalLight(0xfff1d6, 1.8);
            keyLight.position.set(6, 9, 8);
            scene.add(keyLight);

            rimLight = new THREE.DirectionalLight(0x8ec5ff, 1.4);
            rimLight.position.set(-8, -5, -6);
            scene.add(rimLight);

            corePointLight = new THREE.PointLight(0xffcf70, 2.2, 18);
            corePointLight.position.set(0, 0, 1.5);
            scene.add(corePointLight);
        }


    buildSumieHalo();
    // The source shaders light themselves. Keep the showcase light rig private so
    // it does not relight the terrain or the player's ordinary equipment.
    scene.remove(keyLight,rimLight,corePointLight);
    scene.name='Sumi-e Celestial Halo';
    
    bindAuthoredShaderSpace(scene);
    let t=0;
    function update(delta=0, options={}) {
      const dt=Math.min(0.05,Math.max(0,Number(delta)||0)); t+=dt;
      
            // Decay divine power surge smoothly
            state.surgePulse = Math.max(0.0, state.surgePulse - dt * 1.45);

            // Smooth camera & halo orientation with subtle cursor parallax
            state.rotX += (state.targetRotX - state.rotX) * Math.min(1, dt * 8);
            state.rotY += (state.targetRotY - state.rotY) * Math.min(1, dt * 8);

            haloGroup.rotation.x = state.rotX + state.mouseNDC.y * 0.14 + Math.sin(t * 0.8) * 0.04;
            haloGroup.rotation.y = state.rotY + state.mouseNDC.x * 0.18 + Math.cos(t * 0.65) * 0.05;
            haloGroup.rotation.z = t * 0.14;
            haloGroup.position.y = Math.sin(t * 1.3) * 0.16;

            // Orbiting ink splatters & power sparks
            if (dustPoints) {
                dustPoints.rotation.z = -t * 0.28;
                dustPoints.rotation.x = Math.sin(t * 0.5) * 0.12;
            }

            // Dynamic Lighting updates
            keyLight.intensity = 1.5 * state.lightingStrength;
            rimLight.intensity = 1.3 * state.lightingStrength;
            corePointLight.intensity = (1.8 * state.powerIntensity + state.surgePulse * 2.5) * state.lightingStrength;

            // Update Shader Uniforms
            mainBrushMat.uniforms.uTime.value = t;
            mainBrushMat.uniforms.uPower.value = state.powerIntensity;
            mainBrushMat.uniforms.uTurbulence.value = state.inkTurbulence;
            mainBrushMat.uniforms.uLighting.value = state.lightingStrength;
            mainBrushMat.uniforms.uSurge.value = state.surgePulse;

            innerFilamentMat.uniforms.uTime.value = t;
            innerFilamentMat.uniforms.uPower.value = state.powerIntensity;
            innerFilamentMat.uniforms.uSurge.value = state.surgePulse;

            auraGlowMat.uniforms.uTime.value = t;
            auraGlowMat.uniforms.uPower.value = state.powerIntensity;
            auraGlowMat.uniforms.uLighting.value = state.lightingStrength;
            auraGlowMat.uniforms.uSurge.value = state.surgePulse;


    }
    update(0);
    return {group:scene,update,pulse(){state.surgePulse=1.5;},dispose(){disposeAuthoredObjects(scene);}};
}
