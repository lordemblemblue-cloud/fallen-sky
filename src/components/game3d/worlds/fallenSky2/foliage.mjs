// Owner source studio, extracted without demo viewport.
import * as THREE from 'three';

    /**
     * ============================================================================
     * 1. PROCEDURAL PBR TEXTURE GENERATOR (No external URLs, pure crisp detail)
     * ============================================================================
     */
    class ProceduralFoliageTextures {
      /**
       * Generates high-resolution 512x512 albedo, normal, and roughness maps for
       * individual grass blades with parallel vascular veins, midrib crease, and tip browning.
       */
      static createGrassTextures() {
        const size = 512;

        // 1. Albedo Canvas
        const albedoCanvas = document.createElement('canvas');
        albedoCanvas.width = size;
        albedoCanvas.height = size;
        const aCtx = albedoCanvas.getContext('2d');

        // Vertical gradient from rich root chlorophyll to sunlit tip
        const grad = aCtx.createLinearGradient(0, size, 0, 0);
        grad.addColorStop(0.0, '#1e3a16');
        grad.addColorStop(0.25, '#2f5e20');
        grad.addColorStop(0.65, '#4b8b2c');
        grad.addColorStop(0.92, '#7ab83d');
        grad.addColorStop(1.0, '#b5c954');
        aCtx.fillStyle = grad;
        aCtx.fillRect(0, 0, size, size);

        // Parallel vascular micro-veins & central midrib
        for (let x = 0; x < size; x += 2) {
          const normX = (x / size) * 2 - 1; // -1 to 1 across blade width
          const veinWave = Math.sin(normX * Math.PI * 14);
          const isMidrib = Math.abs(normX) < 0.06;

          if (isMidrib) {
            aCtx.fillStyle = 'rgba(195, 235, 130, 0.24)';
          } else if (veinWave > 0.3) {
            aCtx.fillStyle = 'rgba(160, 220, 95, 0.12)';
          } else {
            aCtx.fillStyle = 'rgba(15, 38, 10, 0.14)';
          }
          aCtx.fillRect(x, 0, 2, size);
        }

        // Subtle organic cell speckles
        for (let i = 0; i < 4500; i++) {
          const px = Math.random() * size;
          const py = Math.random() * size;
          aCtx.fillStyle = Math.random() > 0.5 ? 'rgba(220,255,150,0.06)' : 'rgba(10,30,5,0.08)';
          aCtx.fillRect(px, py, 2, 6);
        }

        // 2. Normal Map Canvas (encodes V-fold center crease + longitudinal micro-ridges)
        const normalCanvas = document.createElement('canvas');
        normalCanvas.width = size;
        normalCanvas.height = size;
        const nCtx = normalCanvas.getContext('2d');
        const nImg = nCtx.createImageData(size, size);

        for (let y = 0; y < size; y++) {
          for (let x = 0; x < size; x++) {
            const u = (x / size) * 2 - 1; // -1..1
            // V-crease slope + fine parallel veins
            const creaseSlope = u < 0 ? -0.35 : 0.35;
            const veinSlope = Math.cos(u * Math.PI * 16) * 0.22;
            const nx = THREE.MathUtils.clamp(creaseSlope + veinSlope, -1, 1);
            const ny = Math.sin((y / size) * Math.PI * 40) * 0.04;
            const nz = Math.sqrt(Math.max(0.01, 1.0 - nx * nx - ny * ny));

            const idx = (y * size + x) * 4;
            nImg.data[idx] = (nx * 0.5 + 0.5) * 255;
            nImg.data[idx + 1] = (ny * 0.5 + 0.5) * 255;
            nImg.data[idx + 2] = (nz * 0.5 + 0.5) * 255;
            nImg.data[idx + 3] = 255;
          }
        }
        nCtx.putImageData(nImg, 0, 0);

        // 3. Roughness Map (waxy specular sheen on upper blade, matte base)
        const roughCanvas = document.createElement('canvas');
        roughCanvas.width = size;
        roughCanvas.height = size;
        const rCtx = roughCanvas.getContext('2d');
        const rGrad = rCtx.createLinearGradient(0, size, 0, 0);
        rGrad.addColorStop(0.0, '#d8d8d8'); // rougher base
        rGrad.addColorStop(0.5, '#8c8c8c');
        rGrad.addColorStop(1.0, '#4e4e4e'); // waxy cuticle sheen at top
        rCtx.fillStyle = rGrad;
        rCtx.fillRect(0, 0, size, size);

        const albedoMap = new THREE.CanvasTexture(albedoCanvas);
        albedoMap.colorSpace = THREE.SRGBColorSpace;
        albedoMap.anisotropy = 8;

        const normalMap = new THREE.CanvasTexture(normalCanvas);
        normalMap.anisotropy = 8;

        const roughnessMap = new THREE.CanvasTexture(roughCanvas);

        return { albedoMap, normalMap, roughnessMap };
      }

      /**
       * Generates high-resolution 768x768 procedural bark albedo, bump/normal, and roughness
       * maps with deep vertical fissures, organic ridges, and moss/lichen flecks.
       */
      static createBarkTextures(variant = 'oak') {
        const size = 768;
        const albedoCanvas = document.createElement('canvas');
        albedoCanvas.width = size;
        albedoCanvas.height = size;
        const aCtx = albedoCanvas.getContext('2d');

        const heightCanvas = document.createElement('canvas');
        heightCanvas.width = size;
        heightCanvas.height = size;
        const hCtx = heightCanvas.getContext('2d');

        // Base palette per tree archetype
        const palettes = {
          pine: { base: '#3d281e', ridge: '#5e3f30', crevice: '#1b110c', moss: '#3f542d' },
          oak:  { base: '#463d34', ridge: '#695d50', crevice: '#1f1b16', moss: '#4a6332' },
          maple:{ base: '#57504a', ridge: '#7a726a', crevice: '#292522', moss: '#56693e' }
        };
        const pal = palettes[variant] || palettes.oak;

        aCtx.fillStyle = pal.base;
        aCtx.fillRect(0, 0, size, size);

        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, size, size);

        // Draw interlocking vertical bark plates & deep fissures
        const strands = 260;
        for (let i = 0; i < strands; i++) {
          const startX = Math.random() * size;
          const width = 4 + Math.random() * 14;
          const isCrevice = Math.random() < 0.42;

          aCtx.beginPath();
          hCtx.beginPath();

          let x = startX;
          aCtx.moveTo(x, 0);
          hCtx.moveTo(x, 0);

          for (let y = 0; y <= size; y += 24) {
            x += Math.sin(y * 0.025 + i) * 5 + (Math.random() - 0.5) * 4;
            aCtx.lineTo(x, y);
            hCtx.lineTo(x, y);
          }

          aCtx.lineWidth = width;
          aCtx.strokeStyle = isCrevice ? pal.crevice : pal.ridge;
          aCtx.globalAlpha = isCrevice ? 0.65 : 0.45;
          aCtx.stroke();

          hCtx.lineWidth = width * 0.9;
          hCtx.strokeStyle = isCrevice ? '#181818' : '#e6e6e6';
          hCtx.globalAlpha = 0.55;
          hCtx.stroke();
        }

        // Fine horizontal bark lenticels & grain
        aCtx.globalAlpha = 0.25;
        for (let i = 0; i < 1800; i++) {
          const x = Math.random() * size;
          const y = Math.random() * size;
          const w = 6 + Math.random() * 18;
          aCtx.fillStyle = Math.random() > 0.5 ? pal.crevice : pal.ridge;
          aCtx.fillRect(x, y, w, 2);
        }

        // Subtle lichen / moss clusters for realism
        aCtx.globalAlpha = 0.28;
        for (let i = 0; i < 45; i++) {
          const cx = Math.random() * size;
          const cy = Math.random() * size;
          const r = 8 + Math.random() * 22;
          aCtx.fillStyle = pal.moss;
          aCtx.beginPath();
          aCtx.arc(cx, cy, r, 0, Math.PI * 2);
          aCtx.fill();
        }
        aCtx.globalAlpha = 1.0;

        // Convert height map into tangent-space normal map
        const normalCanvas = document.createElement('canvas');
        normalCanvas.width = size;
        normalCanvas.height = size;
        const nCtx = normalCanvas.getContext('2d');
        const hData = hCtx.getImageData(0, 0, size, size).data;
        const nImg = nCtx.createImageData(size, size);

        const strength = 3.2;
        for (let y = 0; y < size; y++) {
          for (let x = 0; x < size; x++) {
            const xL = (x - 1 + size) % size;
            const xR = (x + 1) % size;
            const yU = (y - 1 + size) % size;
            const yD = (y + 1) % size;

            const hL = hData[(y * size + xL) * 4] / 255;
            const hR = hData[(y * size + xR) * 4] / 255;
            const hU = hData[(yU * size + x) * 4] / 255;
            const hD = hData[(yD * size + x) * 4] / 255;

            const dx = (hL - hR) * strength;
            const dy = (hU - hD) * strength;
            const dz = 1.0;
            const len = Math.hypot(dx, dy, dz);

            const idx = (y * size + x) * 4;
            nImg.data[idx] = ((dx / len) * 0.5 + 0.5) * 255;
            nImg.data[idx + 1] = ((dy / len) * 0.5 + 0.5) * 255;
            nImg.data[idx + 2] = ((dz / len) * 0.5 + 0.5) * 255;
            nImg.data[idx + 3] = 255;
          }
        }
        nCtx.putImageData(nImg, 0, 0);

        const albedoMap = new THREE.CanvasTexture(albedoCanvas);
        albedoMap.colorSpace = THREE.SRGBColorSpace;
        albedoMap.wrapS = albedoMap.wrapT = THREE.RepeatWrapping;
        albedoMap.repeat.set(2, 4);
        albedoMap.anisotropy = 8;

        const normalMap = new THREE.CanvasTexture(normalCanvas);
        normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
        normalMap.repeat.set(2, 4);
        normalMap.anisotropy = 8;

        return { albedoMap, normalMap };
      }

      /**
       * Generates a crisp leaf-cluster normal & micro-vein texture for low-poly foliage facets
       * so every triangle facet catches light like layered individual leaves.
       */
      static createFoliageMicroDetailTexture() {
        const size = 512;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');

        ctx.fillStyle = '#8080ff';
        ctx.fillRect(0, 0, size, size);

        // Stamp overlapping leaf silhouettes with directional normal gradients
        for (let i = 0; i < 220; i++) {
          const cx = Math.random() * size;
          const cy = Math.random() * size;
          const angle = Math.random() * Math.PI * 2;
          const len = 26 + Math.random() * 34;
          const wid = len * 0.52;

          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(angle);

          const grad = ctx.createLinearGradient(-wid, 0, wid, 0);
          grad.addColorStop(0, 'rgb(90, 145, 245)');
          grad.addColorStop(0.5, 'rgb(128, 128, 255)');
          grad.addColorStop(1, 'rgb(168, 110, 245)');

          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(0, -len * 0.5);
          ctx.quadraticCurveTo(wid, 0, 0, len * 0.5);
          ctx.quadraticCurveTo(-wid, 0, 0, -len * 0.5);
          ctx.fill();

          // Central leaf midrib
          ctx.strokeStyle = 'rgb(110, 165, 255)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(0, -len * 0.45);
          ctx.lineTo(0, len * 0.45);
          ctx.stroke();

          ctx.restore();
        }

        const normalMap = new THREE.CanvasTexture(canvas);
        normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
        normalMap.repeat.set(2, 2);
        normalMap.anisotropy = 8;
        return normalMap;
      }
    }

    /**
     * ============================================================================
     * 2. REUSABLE ISOLATED GRASS SYSTEM (`GrassClusterSystem`)
     * - Tapered 5-segment V-creased blade geometry (11 vertices / 9 tris per blade)
     * - GPU instanced rendering (9,600+ blades in a single draw call)
     * - Spring-damped interactive touch/cursor repulsion field + wind turbulence
     * ============================================================================
     */
    class GrassClusterSystem {
      constructor(options = {}) {
        this.bladeCount = options.bladeCount || 9600;
        this.radius = options.radius || 2.15;
        this.bladeHeight = options.bladeHeight || 0.92;
        this.bladeWidth = options.bladeWidth || 0.044;

        this.group = new THREE.Group();
        this.group.name = 'IsolatedGrassCluster';

        // Spring-damped touch physics state (smoothly tracks pointer + velocity ripple)
        this.touchTarget = new THREE.Vector3(999, 999, 999);
        this.touchCurrent = new THREE.Vector3(999, 999, 999);
        this.touchVelocity = new THREE.Vector3(0, 0, 0);
        this.touchActive = 0.0;
        this.touchStrengthImpulse = 0.0;

        this.uniforms = {
          uTime: { value: 0 },
          uWindStrength: { value: 0.55 },
          uWindSpeed: { value: 1.15 },
          uTouchPoint: { value: new THREE.Vector3(999, 999, 999) },
          uTouchVelocity: { value: new THREE.Vector3(0, 0, 0) },
          uTouchRadius: { value: 1.35 },
          uTouchForce: { value: 1.25 },
          uTouchActive: { value: 0.0 }
        };

        this._buildGeometryAndMesh();
      }

      /**
       * Constructs a high-detail tapered 5-segment grass blade with a central V-fold
       * ridge so specular and diffuse lighting vary realistically across the blade width.
       */
      _createVFoldBladeGeometry() {
        const segments = 5;
        const positions = [];
        const normals = [];
        const uvs = [];
        const indices = [];

        for (let i = 0; i <= segments; i++) {
          const t = i / segments; // 0 at root, 1 at tip
          const y = t * this.bladeHeight;
          // Organic taper curve (widest near 20% height, tapering smoothly to sharp tip)
          const widthProfile = Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.82) * (1.0 - Math.pow(t, 1.85)) + (1.0 - t) * 0.35;
          const halfW = this.bladeWidth * 0.5 * Math.max(0.02, widthProfile);
          // Slight natural forward droop at rest
          const zRestCurve = Math.pow(t, 2.2) * 0.14;
          const vFoldDepth = halfW * 0.38;

          if (i < segments) {
            // Left edge, Center V-ridge, Right edge
            positions.push(-halfW, y, zRestCurve);
            positions.push(0.0, y, zRestCurve + vFoldDepth);
            positions.push(halfW, y, zRestCurve);

            // Angled normals across the V-crease for crisp 3D light catching
            const leftN = new THREE.Vector3(-0.48, 0.22, 0.85).normalize();
            const midN = new THREE.Vector3(0.0, 0.25, 0.96).normalize();
            const rightN = new THREE.Vector3(0.48, 0.22, 0.85).normalize();

            normals.push(leftN.x, leftN.y, leftN.z);
            normals.push(midN.x, midN.y, midN.z);
            normals.push(rightN.x, rightN.y, rightN.z);

            uvs.push(0.0, t, 0.5, t, 1.0, t);
          } else {
            // Single pointed tip vertex
            positions.push(0.0, y, zRestCurve + 0.02);
            normals.push(0.0, 0.35, 0.93);
            uvs.push(0.5, 1.0);
          }
        }

        // Build triangle indices for each segment
        for (let i = 0; i < segments - 1; i++) {
          const row0 = i * 3;
          const row1 = (i + 1) * 3;

          // Left quad (2 tris)
          indices.push(row0, row0 + 1, row1);
          indices.push(row0 + 1, row1 + 1, row1);

          // Right quad (2 tris)
          indices.push(row0 + 1, row0 + 2, row1 + 1);
          indices.push(row0 + 2, row1 + 2, row1 + 1);
        }

        // Tip triangles
        const lastRow = (segments - 1) * 3;
        const tipIdx = segments * 3;
        indices.push(lastRow, lastRow + 1, tipIdx);
        indices.push(lastRow + 1, lastRow + 2, tipIdx);

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        geo.setIndex(indices);
        return geo;
      }

      _buildGeometryAndMesh() {
        const baseGeo = this._createVFoldBladeGeometry();
        const instancedGeo = new THREE.InstancedBufferGeometry();
        instancedGeo.index = baseGeo.index;
        instancedGeo.attributes.position = baseGeo.attributes.position;
        instancedGeo.attributes.normal = baseGeo.attributes.normal;
        instancedGeo.attributes.uv = baseGeo.attributes.uv;

        const offsets = new Float32Array(this.bladeCount * 3);
        const scales = new Float32Array(this.bladeCount * 2); // [widthScale, heightScale]
        const orientations = new Float32Array(this.bladeCount * 2); // [yawAngle, stiffness/phase]
        const tintColors = new Float32Array(this.bladeCount * 3);

        const cHealthy = new THREE.Color('#68b836');
        const cDeep = new THREE.Color('#2d661e');
        const cSunlit = new THREE.Color('#a4d448');
        const cDryTip = new THREE.Color('#c7b852');
        const tempCol = new THREE.Color();

        // Organic clumped distribution (dense natural tufts, no square grid edges)
        const numTufts = 42;
        const tuftCenters = [];
        for (let t = 0; t < numTufts; t++) {
          const a = Math.random() * Math.PI * 2;
          const r = Math.pow(Math.random(), 0.62) * (this.radius * 0.85);
          tuftCenters.push({ x: Math.cos(a) * r, z: Math.sin(a) * r });
        }

        for (let i = 0; i < this.bladeCount; i++) {
          let x, z;
          if (Math.random() < 0.72) {
            const tuft = tuftCenters[i % numTufts];
            const spread = 0.08 + Math.random() * 0.36;
            const ang = Math.random() * Math.PI * 2;
            x = tuft.x + Math.cos(ang) * spread;
            z = tuft.z + Math.sin(ang) * spread;
          } else {
            const ang = Math.random() * Math.PI * 2;
            const r = Math.pow(Math.random(), 0.55) * this.radius;
            x = Math.cos(ang) * r;
            z = Math.sin(ang) * r;
          }

          // Taper height gently near the outer rim of the isolated tuft for a clean silhouette
          const distFromCenter = Math.hypot(x, z) / this.radius;
          const edgeFade = THREE.MathUtils.clamp(1.12 - Math.pow(distFromCenter, 2.2) * 0.65, 0.32, 1.15);

          offsets[i * 3] = x;
          offsets[i * 3 + 1] = 0.0;
          offsets[i * 3 + 2] = z;

          const hScale = (0.55 + Math.random() * 0.78) * edgeFade;
          const wScale = 0.75 + Math.random() * 0.65;
          scales[i * 2] = wScale;
          scales[i * 2 + 1] = hScale;

          orientations[i * 2] = Math.random() * Math.PI * 2;
          orientations[i * 2 + 1] = 0.65 + Math.random() * 0.7; // natural flexibility variation

          // Per-blade biological color variation
          const rnd = Math.random();
          if (rnd < 0.45) {
            tempCol.copy(cHealthy).lerp(cDeep, Math.random() * 0.55);
          } else if (rnd < 0.88) {
            tempCol.copy(cHealthy).lerp(cSunlit, Math.random() * 0.65);
          } else {
            tempCol.copy(cSunlit).lerp(cDryTip, Math.random() * 0.6);
          }

          tintColors[i * 3] = tempCol.r;
          tintColors[i * 3 + 1] = tempCol.g;
          tintColors[i * 3 + 2] = tempCol.b;
        }

        instancedGeo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets, 3));
        instancedGeo.setAttribute('aScale', new THREE.InstancedBufferAttribute(scales, 2));
        instancedGeo.setAttribute('aOrientation', new THREE.InstancedBufferAttribute(orientations, 2));
        instancedGeo.setAttribute('aTintColor', new THREE.InstancedBufferAttribute(tintColors, 3));
        instancedGeo.instanceCount = this.bladeCount;

        // Generous bounding sphere so frustum culling never clips animated blades
        instancedGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.5, 0), this.radius + 1.5);

        const { albedoMap, normalMap, roughnessMap } = ProceduralFoliageTextures.createGrassTextures();

        this.material = new THREE.MeshStandardMaterial({
          map: albedoMap,
          normalMap: normalMap,
          normalScale: new THREE.Vector2(1.15, 1.15),
          roughnessMap: roughnessMap,
          roughness: 0.68,
          metalness: 0.02,
          side: THREE.DoubleSide
        });

        // Inject custom wind waves, subsurface translucency, and tactile touch physics into PBR shader
        this.material.onBeforeCompile = (shader) => {
          Object.assign(shader.uniforms, this.uniforms);

          shader.vertexShader = shader.vertexShader
            .replace(
              '#include <common>',
              `
              #include <common>
              attribute vec3 aOffset;
              attribute vec2 aScale;
              attribute vec2 aOrientation;
              attribute vec3 aTintColor;

              uniform float uTime;
              uniform float uWindStrength;
              uniform float uWindSpeed;
              uniform vec3 uTouchPoint;
              uniform vec3 uTouchVelocity;
              uniform float uTouchRadius;
              uniform float uTouchForce;
              uniform float uTouchActive;

              varying vec3 vBladeTint;
              varying float vHeightFactor;

              // Fast 2D organic wave function for multi-scale wind gusts
              float windWave(vec2 p, float t) {
                float w1 = sin(p.x * 1.15 + t * 1.9 + cos(p.y * 0.9 + t * 1.3));
                float w2 = cos(p.y * 1.65 - t * 2.4 + sin(p.x * 1.4 - t * 1.1));
                float flutter = sin((p.x + p.y) * 4.2 + t * 5.5) * 0.22;
                return (w1 * 0.55 + w2 * 0.35 + flutter);
              }
              `
            )
            .replace(
              '#include <beginnormal_vertex>',
              `
              #include <beginnormal_vertex>
              float yaw = aOrientation.x;
              float c = cos(yaw);
              float s = sin(yaw);
              mat2 rotY = mat2(c, -s, s, c);

              objectNormal.xz = rotY * objectNormal.xz;
              // Soften bottom normal upward for lush ambient occlusion & smooth shading
              float hNorm = clamp(position.y / ${this.bladeHeight.toFixed(3)}, 0.0, 1.0);
              objectNormal = normalize(mix(vec3(0.0, 1.0, 0.0), objectNormal, 0.35 + 0.65 * hNorm));
              `
            )
            .replace(
              '#include <begin_vertex>',
              `
              #include <begin_vertex>
              float heightPct = clamp(position.y / ${this.bladeHeight.toFixed(3)}, 0.0, 1.0);
              vHeightFactor = heightPct;
              vBladeTint = aTintColor;

              // Scale and rotate individual blade around its root
              transformed.x *= aScale.x;
              transformed.y *= aScale.y;
              transformed.z *= aScale.x;

              float bYaw = aOrientation.x;
              float bc = cos(bYaw);
              float bs = sin(bYaw);
              transformed.xz = mat2(bc, -bs, bs, bc) * transformed.xz;

              // World root position (in local space of GrassClusterSystem)
              vec3 rootPos = aOffset;
              float flex = aOrientation.y;
              float bendFactor = pow(heightPct, 1.75) * flex;

              // 1. Primary + secondary wind gusts
              float tWind = uTime * uWindSpeed;
              float primaryGust = windWave(rootPos.xz * 0.75, tWind);
              float crossGust = windWave(rootPos.xz * 1.25 + vec2(3.7, -2.1), tWind * 1.18);

              vec2 windDir = normalize(vec2(0.85, 0.42));
              vec2 perpDir = vec2(-windDir.y, windDir.x);

              // Bias wind forward so grass leans gracefully in gusts rather than oscillating symmetrically
              float gustPush = (primaryGust * 0.5 + 0.55) * uWindStrength;
              vec2 windDisplacement = (windDir * gustPush + perpDir * crossGust * uWindStrength * 0.35) * bendFactor * 0.52;

              // 2. Interactive Touch / Cursor Repulsion & Velocity Drag Field
              vec3 worldBladeRoot = (modelMatrix * vec4(rootPos, 1.0)).xyz;
              vec3 toBlade = worldBladeRoot - uTouchPoint;
              float horizontalDist = length(toBlade.xz);
              float verticalDiff = abs(worldBladeRoot.y - uTouchPoint.y);

              vec2 touchPush = vec2(0.0);
              float touchSquashY = 0.0;

              if (uTouchActive > 0.001 && horizontalDist < uTouchRadius && verticalDiff < 1.6) {
                float falloff = 1.0 - (horizontalDist / uTouchRadius);
                falloff = pow(clamp(falloff, 0.0, 1.0), 1.65) * uTouchActive;

                vec2 radialDir = horizontalDist > 0.001 ? normalize(toBlade.xz) : vec2(cos(bYaw), sin(bYaw));
                // Combine radial parting away from finger/cursor + directional brush drag
                vec2 brushDrag = uTouchVelocity.xz * 0.38;
                float ripple = sin(horizontalDist * 9.0 - uTime * 14.0) * 0.14 * falloff;

                touchPush = (radialDir * (uTouchForce * 0.85 + ripple) + brushDrag) * falloff * bendFactor;
                touchSquashY = falloff * bendFactor * 0.28 * uTouchForce;
              }

              transformed.xz += windDisplacement + touchPush;
              // Preserve blade arc length when bent deeply so blades never stretch unnaturally
              float totalBend = length(windDisplacement + touchPush);
              transformed.y -= min(transformed.y * 0.48, totalBend * totalBend * 0.32 + touchSquashY);

              transformed += rootPos;
              `
            );

          shader.fragmentShader = shader.fragmentShader
            .replace(
              '#include <common>',
              `
              #include <common>
              varying vec3 vBladeTint;
              varying float vHeightFactor;
              `
            )
            .replace(
              '#include <color_fragment>',
              `
              #include <color_fragment>
              // Root ambient occlusion + per-blade chlorophyll variation + backlit subsurface glow
              float rootAO = mix(0.32, 1.08, pow(vHeightFactor, 0.65));
              diffuseColor.rgb *= vBladeTint * rootAO;
              `
            )
            .replace(
              '#include <emissivemap_fragment>',
              `
              #include <emissivemap_fragment>
              // Subtle translucent subsurface scattering near thin upper tips
              totalEmissiveRadiance += vBladeTint * pow(vHeightFactor, 2.6) * 0.11;
              `
            );
        };

        this.mesh = new THREE.Mesh(instancedGeo, this.material);
        this.mesh.castShadow = true;
        this.mesh.receiveShadow = true;
        this.mesh.frustumCulled = false;
        this.group.add(this.mesh);
      }

      setDensity(ratio) {
        this.mesh.geometry.instanceCount = Math.max(200, Math.floor(this.bladeCount * ratio));
      }

      setTouchPoint(worldPoint, isActive) {
        if (isActive) {
          this.touchTarget.copy(worldPoint);
          this.touchActive = Math.min(1.0, this.touchActive + 0.25);
        } else {
          this.touchActive *= 0.92;
        }
      }

      triggerImpulse(worldPoint) {
        this.touchTarget.copy(worldPoint);
        this.touchActive = 1.0;
        this.touchStrengthImpulse = 0.85;
      }

      update(dt, elapsed, params) {
        this.uniforms.uTime.value = elapsed;
        this.uniforms.uWindStrength.value = params.windStrength;
        this.uniforms.uWindSpeed.value = params.windSpeed;
        this.uniforms.uTouchRadius.value = params.touchRadius;
        this.uniforms.uTouchForce.value = params.touchForce + this.touchStrengthImpulse;

        this.touchStrengthImpulse *= Math.pow(0.08, dt);

        if (this.touchActive > 0.002) {
          // Spring-damper tracking for smooth physical brushing motion
          const prevX = this.touchCurrent.x;
          const prevZ = this.touchCurrent.z;
          const lerpFactor = 1.0 - Math.exp(-18.0 * dt);
          this.touchCurrent.lerp(this.touchTarget, lerpFactor);

          const vx = (this.touchCurrent.x - prevX) / Math.max(dt, 0.001);
          const vz = (this.touchCurrent.z - prevZ) / Math.max(dt, 0.001);
          this.touchVelocity.lerp(new THREE.Vector3(vx, 0, vz), 0.25);

          this.uniforms.uTouchPoint.value.copy(this.touchCurrent);
          this.uniforms.uTouchVelocity.value.copy(this.touchVelocity);
        } else {
          this.touchVelocity.multiplyScalar(0.85);
        }

        this.uniforms.uTouchActive.value = this.touchActive;
      }
    }

    /**
     * ============================================================================
     * 3. REUSABLE ISOLATED LOW-POLY TREE SYSTEM (`LowPolyTreeSystem`)
     * - Procedural articulated branching trunks, root buttresses, & tapered limbs
     * - High-resolution procedural bark fissures + normal maps
     * - Layered faceted low-poly foliage crowns with vertex AO & subsurface glow
     * - Spring-damped Touch / Shake physics + falling leaf particles on impact
     * ============================================================================
     */
    class LowPolyTreeSystem {
      constructor(archetype = 'oak') {
        this.archetype = archetype; // 'pine' | 'oak' | 'maple'
        this.group = new THREE.Group();
        this.group.name = `LowPolyTree_${archetype}`;

        // Spring-damper harmonic oscillator for tree canopy & upper trunk touch response
        this.swayDisplacement = new THREE.Vector2(0, 0);
        this.swayVelocity = new THREE.Vector2(0, 0);
        this.rustleIntensity = 0.0;

        this.uniforms = {
          uTime: { value: 0 },
          uWindStrength: { value: 0.55 },
          uWindSpeed: { value: 1.15 },
          uTouchSway: { value: new THREE.Vector2(0, 0) },
          uRustle: { value: 0.0 }
        };

        this.fallingLeaves = [];
        this._buildTree();
      }

      /**
       * Helper: appends a tapered, twisted low-poly tubular limb along a 3D CatmullRomCurve3
       * with vertex attributes encoding height/flexibility so upper branches sway naturally.
       */
      _buildBranchTube(curve, radiusBottom, radiusTop, radialSegments, tubularSegments, twistAngle, geometryData) {
        const frames = curve.computeFrenetFrames(tubularSegments, false);
        const startVertexIndex = geometryData.positions.length / 3;

        for (let i = 0; i <= tubularSegments; i++) {
          const t = i / tubularSegments;
          const pt = curve.getPointAt(t);
          // Root flare near t = 0, smooth taper toward tip
          const flare = t < 0.18 ? Math.pow(1.0 - t / 0.18, 2.0) * radiusBottom * 0.42 : 0.0;
          const r = THREE.MathUtils.lerp(radiusBottom, radiusTop, Math.pow(t, 0.85)) + flare;

          const N = frames.normals[i];
          const B = frames.binormals[i];

          for (let j = 0; j < radialSegments; j++) {
            const theta = (j / radialSegments) * Math.PI * 2 + t * twistAngle;
            // Subtle fluted bark ribbing on trunk
            const rib = 1.0 + Math.sin(theta * 5.0 + t * 3.0) * 0.08 * (1.0 - t);
            const sin = Math.sin(theta);
            const cos = -Math.cos(theta);

            const nx = cos * N.x + sin * B.x;
            const ny = cos * N.y + sin * B.y;
            const nz = cos * N.z + sin * B.z;

            const vx = pt.x + r * rib * nx;
            const vy = pt.y + r * rib * ny;
            const vz = pt.z + r * rib * nz;

            geometryData.positions.push(vx, vy, vz);
            geometryData.normals.push(nx, ny, nz);
            geometryData.uvs.push(j / radialSegments, t * 2.5);
            // Store height-based flexibility weight
            geometryData.flexWeights.push(Math.max(0, (vy - 0.35) * 0.25));
          }
        }

        for (let i = 0; i < tubularSegments; i++) {
          for (let j = 0; j < radialSegments; j++) {
            const jNext = (j + 1) % radialSegments;
            const a = startVertexIndex + i * radialSegments + j;
            const b = startVertexIndex + (i + 1) * radialSegments + j;
            const c = startVertexIndex + (i + 1) * radialSegments + jNext;
            const d = startVertexIndex + i * radialSegments + jNext;

            geometryData.indices.push(a, b, d);
            geometryData.indices.push(b, c, d);
          }
        }
      }

      /**
       * Helper: appends a sculpted, low-poly faceted foliage cluster with baked vertex
       * ambient occlusion (darker core, sun-kissed outer crown) and organic vertex perturbation.
       */
      _buildFoliageCluster(center, scaleVec, detailLevel, palette, seed, foliageData) {
        const baseIco = new THREE.IcosahedronGeometry(1.0, detailLevel);
        const nonIndexed = baseIco.toNonIndexed(); // Crisp faceted low-poly shading!
        const pos = nonIndexed.attributes.position;

        const cShadow = new THREE.Color(palette.shadow);
        const cMid = new THREE.Color(palette.mid);
        const cHighlight = new THREE.Color(palette.highlight);
        const tempColor = new THREE.Color();

        // Deterministic vertex displacement table based on quantized position so shared triangle corners stay watertight
        const perturbVertex = (vx, vy, vz) => {
          const hash = Math.sin(vx * 12.9898 + vy * 78.233 + vz * 37.719 + seed) * 43758.5453;
          const n1 = (hash - Math.floor(hash)) * 2.0 - 1.0;
          const wave = Math.sin(vx * 3.1 + seed) * Math.cos(vz * 3.1 - seed) * 0.16;
          const disp = 1.0 + n1 * 0.16 + wave;
          return new THREE.Vector3(
            vx * scaleVec.x * disp + center.x,
            vy * scaleVec.y * disp + center.y,
            vz * scaleVec.z * disp + center.z
          );
        };

        for (let i = 0; i < pos.count; i += 3) {
          const p0 = perturbVertex(pos.getX(i), pos.getY(i), pos.getZ(i));
          const p1 = perturbVertex(pos.getX(i + 1), pos.getY(i + 1), pos.getZ(i + 1));
          const p2 = perturbVertex(pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2));

          // Compute crisp face normal
          const e1 = new THREE.Vector3().subVectors(p1, p0);
          const e2 = new THREE.Vector3().subVectors(p2, p0);
          const faceNormal = new THREE.Vector3().crossVectors(e1, e2).normalize();

          const triVerts = [p0, p1, p2];
          for (const v of triVerts) {
            foliageData.positions.push(v.x, v.y, v.z);
            foliageData.normals.push(faceNormal.x, faceNormal.y, faceNormal.z);
            foliageData.uvs.push((v.x + v.z) * 0.65, v.y * 0.65);

            // Ambient occlusion: underside & center are shaded, top/outer facets are sunlit
            const localUp = THREE.MathUtils.clamp((v.y - (center.y - scaleVec.y)) / (scaleVec.y * 2.0), 0, 1);
            const sunDot = THREE.MathUtils.clamp(faceNormal.y * 0.5 + 0.5, 0, 1);
            const lightFactor = localUp * 0.65 + sunDot * 0.35;

            if (lightFactor < 0.48) {
              tempColor.copy(cShadow).lerp(cMid, lightFactor / 0.48);
            } else {
              tempColor.copy(cMid).lerp(cHighlight, (lightFactor - 0.48) / 0.52);
            }

            foliageData.colors.push(tempColor.r, tempColor.g, tempColor.b);
            // Flexibility & phase per cluster
            foliageData.clusterMeta.push(Math.max(0.1, (v.y - 0.6) * 0.35), seed);
          }
        }
      }

      _buildTree() {
        const barkData = { positions: [], normals: [], uvs: [], indices: [], flexWeights: [] };
        const foliageData = { positions: [], normals: [], uvs: [], colors: [], clusterMeta: [] };

        if (this.archetype === 'pine') {
          // --- ARCHETYPE 1: ANCIENT WIND-SWEPT ALPINE PINE ---
          const trunkCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(0, 0, 0),
            new THREE.Vector3(0.08, 0.9, 0.04),
            new THREE.Vector3(-0.12, 1.9, -0.05),
            new THREE.Vector3(0.06, 2.9, 0.08),
            new THREE.Vector3(0.14, 3.85, 0.12)
          ]);
          this._buildBranchTube(trunkCurve, 0.22, 0.035, 7, 12, 0.55, barkData);

          // Exposed gnarled root buttresses (isolated floating base detail)
          for (let r = 0; r < 5; r++) {
            const ang = (r / 5) * Math.PI * 2 + 0.3;
            const rootCurve = new THREE.CatmullRomCurve3([
              new THREE.Vector3(Math.cos(ang) * 0.08, 0.28, Math.sin(ang) * 0.08),
              new THREE.Vector3(Math.cos(ang) * 0.28, 0.06, Math.sin(ang) * 0.28),
              new THREE.Vector3(Math.cos(ang) * 0.48, -0.04, Math.sin(ang) * 0.48)
            ]);
            this._buildBranchTube(rootCurve, 0.09, 0.018, 5, 5, 0.2, barkData);
          }

          // Tiered conifer boughs + layered needle pads
          const pinePalette = { shadow: '#132a1c', mid: '#21472c', highlight: '#437341' };
          const tiers = 6;
          for (let t = 0; t < tiers; t++) {
            const pct = t / (tiers - 1);
            const yBase = 1.25 + pct * 2.35;
            const tierRadius = THREE.MathUtils.lerp(1.25, 0.28, Math.pow(pct, 0.85));
            const branchCount = t < 4 ? 4 : 3;

            for (let b = 0; b < branchCount; b++) {
              const ang = (b / branchCount) * Math.PI * 2 + t * 1.15;
              const bx = Math.cos(ang) * tierRadius;
              const bz = Math.sin(ang) * tierRadius;

              const bCurve = new THREE.CatmullRomCurve3([
                new THREE.Vector3(0, yBase, 0),
                new THREE.Vector3(bx * 0.55, yBase - 0.14, bz * 0.55),
                new THREE.Vector3(bx, yBase - 0.04, bz)
              ]);
              this._buildBranchTube(bCurve, 0.065 * (1 - pct * 0.5), 0.015, 5, 4, 0.15, barkData);

              // Flattened low-poly needle pad cluster at branch tip
              this._buildFoliageCluster(
                new THREE.Vector3(bx * 0.92, yBase + 0.06, bz * 0.92),
                new THREE.Vector3(tierRadius * 0.58, 0.24 * (1.1 - pct * 0.35), tierRadius * 0.58),
                1,
                pinePalette,
                t * 17 + b * 31,
                foliageData
              );
            }
          }
          // Crown spire
          this._buildFoliageCluster(
            new THREE.Vector3(0.14, 3.95, 0.12),
            new THREE.Vector3(0.34, 0.52, 0.34),
            1,
            pinePalette,
            99,
            foliageData
          );

        } else if (this.archetype === 'oak') {
          // --- ARCHETYPE 2: GNARLED BROADLEAF OAK ---
          const trunkCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(0, 0, 0),
            new THREE.Vector3(-0.07, 0.65, 0.05),
            new THREE.Vector3(0.05, 1.35, -0.04),
            new THREE.Vector3(0.0, 1.95, 0.02)
          ]);
          this._buildBranchTube(trunkCurve, 0.31, 0.14, 8, 9, 0.4, barkData);

          // Heavy root buttresses
          for (let r = 0; r < 6; r++) {
            const ang = (r / 6) * Math.PI * 2 + 0.15;
            const rootCurve = new THREE.CatmullRomCurve3([
              new THREE.Vector3(Math.cos(ang) * 0.14, 0.36, Math.sin(ang) * 0.14),
              new THREE.Vector3(Math.cos(ang) * 0.38, 0.08, Math.sin(ang) * 0.38),
              new THREE.Vector3(Math.cos(ang) * 0.62, -0.05, Math.sin(ang) * 0.62)
            ]);
            this._buildBranchTube(rootCurve, 0.13, 0.022, 5, 5, 0.25, barkData);
          }

          const oakPalette = { shadow: '#1f3b16', mid: '#3e6e24', highlight: '#76ab38' };
          const primaryLimbs = [
            { dir: new THREE.Vector3(0.95, 0.85, 0.35), len: 1.35, rad: 0.11 },
            { dir: new THREE.Vector3(-0.88, 0.92, 0.48), len: 1.32, rad: 0.11 },
            { dir: new THREE.Vector3(0.15, 0.88, -0.98), len: 1.28, rad: 0.105 },
            { dir: new THREE.Vector3(-0.25, 1.15, -0.15), len: 1.15, rad: 0.10 },
            { dir: new THREE.Vector3(0.45, 0.72, 0.88), len: 1.18, rad: 0.095 }
          ];

          primaryLimbs.forEach((limb, idx) => {
            const d = limb.dir.clone().normalize();
            const start = new THREE.Vector3(0, 1.65 + (idx % 2) * 0.22, 0);
            const mid = start.clone().addScaledVector(d, limb.len * 0.55).add(new THREE.Vector3(0, 0.15, 0));
            const end = start.clone().addScaledVector(d, limb.len);

            const bCurve = new THREE.CatmullRomCurve3([start, mid, end]);
            this._buildBranchTube(bCurve, limb.rad, 0.032, 6, 6, 0.3, barkData);

            // Secondary fork twig
            const forkDir = d.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.65);
            const forkEnd = mid.clone().addScaledVector(forkDir, limb.len * 0.62);
            const fCurve = new THREE.CatmullRomCurve3([mid, forkEnd]);
            this._buildBranchTube(fCurve, limb.rad * 0.65, 0.02, 5, 3, 0.1, barkData);

            // Rich overlapping low-poly leaf clouds
            this._buildFoliageCluster(
              end.clone().add(new THREE.Vector3(0, 0.12, 0)),
              new THREE.Vector3(0.88, 0.62, 0.88),
              1,
              oakPalette,
              idx * 23 + 7,
              foliageData
            );
            this._buildFoliageCluster(
              forkEnd.clone().add(new THREE.Vector3(0, 0.08, 0)),
              new THREE.Vector3(0.68, 0.52, 0.68),
              1,
              oakPalette,
              idx * 41 + 19,
              foliageData
            );
          });

          // Central upper crown dome
          this._buildFoliageCluster(
            new THREE.Vector3(0.0, 3.05, 0.05),
            new THREE.Vector3(1.12, 0.78, 1.05),
            1,
            oakPalette,
            303,
            foliageData
          );

        } else {
          // --- ARCHETYPE 3: SCULPTED AUTUMN / SUMI MAPLE ---
          const trunkCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(0, 0, 0),
            new THREE.Vector3(0.14, 0.65, -0.06),
            new THREE.Vector3(-0.12, 1.35, 0.08),
            new THREE.Vector3(0.06, 2.05, 0.04)
          ]);
          this._buildBranchTube(trunkCurve, 0.21, 0.085, 7, 10, 0.65, barkData);

          for (let r = 0; r < 5; r++) {
            const ang = (r / 5) * Math.PI * 2 + 0.5;
            const rootCurve = new THREE.CatmullRomCurve3([
              new THREE.Vector3(Math.cos(ang) * 0.09, 0.26, Math.sin(ang) * 0.09),
              new THREE.Vector3(Math.cos(ang) * 0.34, 0.05, Math.sin(ang) * 0.34),
              new THREE.Vector3(Math.cos(ang) * 0.52, -0.04, Math.sin(ang) * 0.52)
            ]);
            this._buildBranchTube(rootCurve, 0.08, 0.015, 5, 4, 0.2, barkData);
          }

          const maplePalette = { shadow: '#5e1612', mid: '#b8321a', highlight: '#f28c28' };
          const mapleArms = [
            { pos: new THREE.Vector3(-0.85, 2.25, 0.42), scale: new THREE.Vector3(0.86, 0.36, 0.78) },
            { pos: new THREE.Vector3(0.92, 2.45, -0.32), scale: new THREE.Vector3(0.88, 0.38, 0.82) },
            { pos: new THREE.Vector3(0.18, 2.75, 0.82), scale: new THREE.Vector3(0.82, 0.36, 0.76) },
            { pos: new THREE.Vector3(-0.22, 2.95, -0.76), scale: new THREE.Vector3(0.78, 0.35, 0.74) },
            { pos: new THREE.Vector3(0.08, 3.35, 0.06), scale: new THREE.Vector3(0.94, 0.44, 0.92) }
          ];

          mapleArms.forEach((arm, idx) => {
            const bCurve = new THREE.CatmullRomCurve3([
              new THREE.Vector3(0.04, 1.55 + idx * 0.14, 0.03),
              new THREE.Vector3(arm.pos.x * 0.55, arm.pos.y - 0.18, arm.pos.z * 0.55),
              arm.pos.clone().add(new THREE.Vector3(0, -0.06, 0))
            ]);
            this._buildBranchTube(bCurve, 0.068, 0.018, 5, 6, 0.25, barkData);

            this._buildFoliageCluster(
              arm.pos,
              arm.scale,
              1,
              maplePalette,
              idx * 53 + 11,
              foliageData
            );
          });
        }

        // Assemble Bark Mesh
        const barkGeo = new THREE.BufferGeometry();
        barkGeo.setAttribute('position', new THREE.Float32BufferAttribute(barkData.positions, 3));
        barkGeo.setAttribute('normal', new THREE.Float32BufferAttribute(barkData.normals, 3));
        barkGeo.setAttribute('uv', new THREE.Float32BufferAttribute(barkData.uvs, 2));
        barkGeo.setAttribute('aFlexWeight', new THREE.Float32BufferAttribute(barkData.flexWeights, 1));
        barkGeo.setIndex(barkData.indices);
        barkGeo.computeVertexNormals();

        const { albedoMap, normalMap } = ProceduralFoliageTextures.createBarkTextures(this.archetype);
        this.barkMaterial = new THREE.MeshStandardMaterial({
          map: albedoMap,
          normalMap: normalMap,
          normalScale: new THREE.Vector2(1.45, 1.45),
          roughness: 0.88,
          metalness: 0.02
        });
        this._injectTreeSwayShader(this.barkMaterial, false);

        this.barkMesh = new THREE.Mesh(barkGeo, this.barkMaterial);
        this.barkMesh.castShadow = true;
        this.barkMesh.receiveShadow = true;
        this.group.add(this.barkMesh);

        // Assemble Low-Poly Foliage Crown Mesh
        const foliageGeo = new THREE.BufferGeometry();
        foliageGeo.setAttribute('position', new THREE.Float32BufferAttribute(foliageData.positions, 3));
        foliageGeo.setAttribute('normal', new THREE.Float32BufferAttribute(foliageData.normals, 3));
        foliageGeo.setAttribute('uv', new THREE.Float32BufferAttribute(foliageData.uvs, 2));
        foliageGeo.setAttribute('color', new THREE.Float32BufferAttribute(foliageData.colors, 3));
        foliageGeo.setAttribute('aClusterMeta', new THREE.Float32BufferAttribute(foliageData.clusterMeta, 2));

        const leafNormalMap = ProceduralFoliageTextures.createFoliageMicroDetailTexture();
        this.foliageMaterial = new THREE.MeshStandardMaterial({
          vertexColors: true,
          normalMap: leafNormalMap,
          normalScale: new THREE.Vector2(0.85, 0.85),
          roughness: 0.62,
          metalness: 0.02,
          flatShading: false
        });
        this._injectTreeSwayShader(this.foliageMaterial, true);

        this.foliageMesh = new THREE.Mesh(foliageGeo, this.foliageMaterial);
        this.foliageMesh.castShadow = true;
        this.foliageMesh.receiveShadow = true;
        this.group.add(this.foliageMesh);
      }

      _injectTreeSwayShader(material, isFoliage) {
        material.onBeforeCompile = (shader) => {
          Object.assign(shader.uniforms, this.uniforms);

          shader.vertexShader = shader.vertexShader
            .replace(
              '#include <common>',
              `
              #include <common>
              ${isFoliage ? 'attribute vec2 aClusterMeta;' : 'attribute float aFlexWeight;'}
              uniform float uTime;
              uniform float uWindStrength;
              uniform float uWindSpeed;
              uniform vec2 uTouchSway;
              uniform float uRustle;
              `
            )
            .replace(
              '#include <begin_vertex>',
              `
              #include <begin_vertex>
              ${
                isFoliage
                  ? `
                  float flex = aClusterMeta.x;
                  float phase = aClusterMeta.y;
                  float tW = uTime * uWindSpeed;
                  // Macro canopy sway + high-frequency leaf-cluster rustle on touch/gusts
                  vec2 macroWind = vec2(
                    sin(tW * 1.4 + phase * 0.2) * 0.14 + 0.06,
                    cos(tW * 1.15 + phase * 0.3) * 0.10
                  ) * uWindStrength * flex;

                  float rustleAmp = (0.025 * uWindStrength + uRustle * 0.095) * flex;
                  vec3 leafFlutter = vec3(
                    sin(uTime * 19.0 + transformed.y * 8.0 + phase),
                    cos(uTime * 23.0 + transformed.x * 9.0),
                    sin(uTime * 17.0 + transformed.z * 8.0 - phase)
                  ) * rustleAmp;

                  transformed.xz += macroWind + uTouchSway * flex * 0.85;
                  transformed += leafFlutter;
                  `
                  : `
                  float flex = aFlexWeight;
                  float tW = uTime * uWindSpeed;
                  vec2 trunkWind = vec2(
                    sin(tW * 1.4) * 0.12 + 0.05,
                    cos(tW * 1.15) * 0.08
                  ) * uWindStrength * flex;
                  transformed.xz += trunkWind + uTouchSway * flex * 0.72;
                  `
              }
              `
            );

          if (isFoliage) {
            shader.fragmentShader = shader.fragmentShader.replace(
              '#include <emissivemap_fragment>',
              `
              #include <emissivemap_fragment>
              totalEmissiveRadiance += diffuseColor.rgb * 0.12;
              `
            );
          }
        };
      }

      /**
       * Delivers a physical tactile poke/impulse to the tree, shaking branches and releasing
       * a few drifting low-poly leaves.
       */
      applyTouchImpulse(dirX, dirZ, strength = 1.0) {
        this.swayVelocity.x += dirX * strength * 4.2;
        this.swayVelocity.y += dirZ * strength * 4.2;
        this.rustleIntensity = Math.min(1.4, this.rustleIntensity + strength * 0.85);

        // Spawn 4–7 falling leaves from the canopy
        const leafCount = Math.floor(3 + strength * 4);
        const leafColor =
          this.archetype === 'maple'
            ? 0xe85d22
            : this.archetype === 'pine'
            ? 0x2e5e36
            : 0x6ba332;

        for (let i = 0; i < leafCount; i++) {
          const leafGeo = new THREE.BufferGeometry();
          leafGeo.setAttribute(
            'position',
            new THREE.Float32BufferAttribute([0, 0.05, 0, -0.035, 0, 0, 0.035, 0, 0, 0, -0.05, 0.01], 3)
          );
          leafGeo.setIndex([0, 1, 2, 1, 3, 2]);
          leafGeo.computeVertexNormals();

          const leafMat = new THREE.MeshStandardMaterial({
            color: leafColor,
            roughness: 0.6,
            side: THREE.DoubleSide
          });
          const leafMesh = new THREE.Mesh(leafGeo, leafMat);
          leafMesh.position.set(
            (Math.random() - 0.5) * 1.4,
            1.9 + Math.random() * 1.3,
            (Math.random() - 0.5) * 1.4
          );
          this.group.add(leafMesh);

          this.fallingLeaves.push({
            mesh: leafMesh,
            vel: new THREE.Vector3((Math.random() - 0.5) * 0.8 + dirX * 0.5, -0.35 - Math.random() * 0.35, (Math.random() - 0.5) * 0.8 + dirZ * 0.5),
            rotSpeed: new THREE.Vector3(Math.random() * 6, Math.random() * 6, Math.random() * 6),
            life: 2.6 + Math.random() * 1.2
          });
        }
      }

      update(dt, elapsed, params) {
        this.uniforms.uTime.value = elapsed;
        this.uniforms.uWindStrength.value = params.windStrength;
        this.uniforms.uWindSpeed.value = params.windSpeed;

        // Damped harmonic spring oscillation for trunk & canopy sway
        const stiffness = 36.0;
        const damping = 4.6;
        const ax = -stiffness * this.swayDisplacement.x - damping * this.swayVelocity.x;
        const az = -stiffness * this.swayDisplacement.y - damping * this.swayVelocity.y;

        this.swayVelocity.x += ax * dt;
        this.swayVelocity.y += az * dt;
        this.swayDisplacement.x += this.swayVelocity.x * dt;
        this.swayDisplacement.y += this.swayVelocity.y * dt;

        this.rustleIntensity *= Math.pow(0.14, dt);

        this.uniforms.uTouchSway.value.copy(this.swayDisplacement);
        this.uniforms.uRustle.value = this.rustleIntensity;

        // Update drifting leaves
        for (let i = this.fallingLeaves.length - 1; i >= 0; i--) {
          const leaf = this.fallingLeaves[i];
          leaf.life -= dt;
          if (leaf.life <= 0 || leaf.mesh.position.y < -0.25) {
            this.group.remove(leaf.mesh);
            leaf.mesh.geometry.dispose();
            leaf.mesh.material.dispose();
            this.fallingLeaves.splice(i, 1);
            continue;
          }
          leaf.mesh.position.x += (leaf.vel.x + Math.sin(elapsed * 3.5 + i) * 0.35 * params.windStrength) * dt;
          leaf.mesh.position.y += leaf.vel.y * dt;
          leaf.mesh.position.z += (leaf.vel.z + Math.cos(elapsed * 3.1 + i) * 0.35 * params.windStrength) * dt;
          leaf.mesh.rotation.x += leaf.rotSpeed.x * dt;
          leaf.mesh.rotation.y += leaf.rotSpeed.y * dt;
          leaf.mesh.rotation.z += leaf.rotSpeed.z * dt;
        }
      }
    }
export {GrassClusterSystem, LowPolyTreeSystem};
