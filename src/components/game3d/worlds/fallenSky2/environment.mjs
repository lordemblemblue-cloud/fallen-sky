// Owner source studio, extracted without demo viewport.
import * as THREE from 'three';
    /**
     * ============================================================================
     * 1. PROCEDURAL 512x512 HIGH-FREQUENCY PBR TEXTURE GENERATOR
     *    Generates crisp normal & roughness maps (NO smooth plastic textures)
     *    so every carved rock dent, leaf vein, and gravel pebble catches light.
     * ============================================================================
     */
    class ProceduralEnvTextures {
      static _heightToNormalCanvas(heightField, size, strength) {
        const normalCanvas = document.createElement('canvas');
        normalCanvas.width = size;
        normalCanvas.height = size;
        const nCtx = normalCanvas.getContext('2d');
        const nImg = nCtx.createImageData(size, size);

        for (let y = 0; y < size; y++) {
          const yU = (y - 1 + size) % size;
          const yD = (y + 1) % size;
          for (let x = 0; x < size; x++) {
            const xL = (x - 1 + size) % size;
            const xR = (x + 1) % size;

            const dx = (heightField[y * size + xL] - heightField[y * size + xR]) * strength;
            const dy = (heightField[yU * size + x] - heightField[yD * size + x]) * strength;
            const dz = 1.0;
            const invLen = 1.0 / Math.hypot(dx, dy, dz);

            const idx = (y * size + x) * 4;
            nImg.data[idx] = ((dx * invLen) * 0.5 + 0.5) * 255;
            nImg.data[idx + 1] = ((dy * invLen) * 0.5 + 0.5) * 255;
            nImg.data[idx + 2] = ((dz * invLen) * 0.5 + 0.5) * 255;
            nImg.data[idx + 3] = 255;
          }
        }
        nCtx.putImageData(nImg, 0, 0);
        return normalCanvas;
      }

      /**
       * 512x512 Craggy Granite / Slate Normal & Roughness maps with micro-fractures,
       * crystalline mineral speckles, and stratified rock grain.
       */
      static createRockMaps() {
        const size = 512;
        const heightField = new Float32Array(size * size);
        const roughCanvas = document.createElement('canvas');
        roughCanvas.width = size;
        roughCanvas.height = size;
        const rCtx = roughCanvas.getContext('2d');
        const rImg = rCtx.createImageData(size, size);

        // Precompute fracture crack lines
        const cracks = [];
        for (let i = 0; i < 28; i++) {
          cracks.push({
            x0: Math.random() * size,
            y0: Math.random() * size,
            ang: Math.random() * Math.PI * 2,
            len: 40 + Math.random() * 140
          });
        }

        for (let y = 0; y < size; y++) {
          for (let x = 0; x < size; x++) {
            // Multi-octave deterministic mineral grain
            const h1 = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
            const grainFine = (h1 - Math.floor(h1)) * 2.0 - 1.0;

            const h2 = Math.sin(Math.floor(x / 4) * 39.346 + Math.floor(y / 4) * 11.135) * 24634.6345;
            const pitBlock = (h2 - Math.floor(h2)) * 2.0 - 1.0;

            // Stratified slate layers
            const strata = Math.sin(y * 0.14 + Math.sin(x * 0.05) * 2.2) * 0.35;

            let h = grainFine * 0.42 + pitBlock * 0.38 + strata;

            // Carve sharp micro-fissure cracks
            for (let c = 0; c < cracks.length; c++) {
              const cr = cracks[c];
              const dx = x - cr.x0;
              const dy = y - cr.y0;
              const along = dx * Math.cos(cr.ang) + dy * Math.sin(cr.ang);
              if (along > 0 && along < cr.len) {
                const perp = Math.abs(-dx * Math.sin(cr.ang) + dy * Math.cos(cr.ang) + Math.sin(along * 0.15) * 3.0);
                if (perp < 2.2) {
                  h -= (1.0 - perp / 2.2) * 0.85;
                }
              }
            }

            heightField[y * size + x] = h;

            // Roughness: quartz flecks glint slightly, crevices are matte
            const idx = (y * size + x) * 4;
            const quartzGlint = grainFine > 0.92;
            const rVal = quartzGlint ? 85 : THREE.MathUtils.clamp(Math.floor(195 - h * 34), 125, 245);
            rImg.data[idx] = rVal;
            rImg.data[idx + 1] = rVal;
            rImg.data[idx + 2] = rVal;
            rImg.data[idx + 3] = 255;
          }
        }
        rCtx.putImageData(rImg, 0, 0);

        const normalCanvas = this._heightToNormalCanvas(heightField, size, 3.4);
        const normalMap = new THREE.CanvasTexture(normalCanvas);
        normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
        normalMap.repeat.set(2, 2);

        const roughnessMap = new THREE.CanvasTexture(roughCanvas);
        roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
        roughnessMap.repeat.set(2, 2);

        return { normalMap, roughnessMap };
      }

      /**
       * 512x512 Leaf Vein & Serrated Foliage Normal + Roughness maps so every low-poly
       * leaf diamond displays crisp central midribs, lateral veins, and cellular texture.
       */
      static createFoliageMaps() {
        const size = 512;
        const heightField = new Float32Array(size * size);
        const roughCanvas = document.createElement('canvas');
        roughCanvas.width = size;
        roughCanvas.height = size;
        const rCtx = roughCanvas.getContext('2d');
        const rImg = rCtx.createImageData(size, size);

        for (let y = 0; y < size; y++) {
          const ny = y / size; // 0..1 from stem to tip
          for (let x = 0; x < size; x++) {
            const nx = Math.abs((x / size) * 2.0 - 1.0); // 0 at midrib, 1 at leaf margin

            // Central midrib ridge
            const midrib = Math.exp(-nx * 18.0) * 0.85;
            // Chevron lateral veins branching at 45 degrees
            const chevronPhase = (ny * 12.0 - nx * 7.5) * Math.PI * 2.0;
            const lateralVeins = Math.max(0, Math.sin(chevronPhase)) * (1.0 - nx * 0.6) * 0.45;
            // Fine organic leaf cell grain
            const hash = Math.sin(x * 23.17 + y * 91.7) * 19341.23;
            const cell = (hash - Math.floor(hash)) * 0.25;

            const h = midrib + lateralVeins + cell;
            heightField[y * size + x] = h;

            const idx = (y * size + x) * 4;
            const rVal = THREE.MathUtils.clamp(Math.floor(148 - h * 42 + cell * 40), 75, 210);
            rImg.data[idx] = rVal;
            rImg.data[idx + 1] = rVal;
            rImg.data[idx + 2] = rVal;
            rImg.data[idx + 3] = 255;
          }
        }
        rCtx.putImageData(rImg, 0, 0);

        const normalCanvas = this._heightToNormalCanvas(heightField, size, 3.1);
        const normalMap = new THREE.CanvasTexture(normalCanvas);
        normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;

        const roughnessMap = new THREE.CanvasTexture(roughCanvas);
        roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;

        return { normalMap, roughnessMap };
      }

      /**
       * 512x512 Coarse Dirt Road & Embedded Gravel Grit Normal + Roughness maps.
       */
      static createDirtRoadMaps() {
        const size = 512;
        const heightField = new Float32Array(size * size);
        const roughCanvas = document.createElement('canvas');
        roughCanvas.width = size;
        roughCanvas.height = size;
        const rCtx = roughCanvas.getContext('2d');
        const rImg = rCtx.createImageData(size, size);

        // Scatter 420 embedded gravel stones into the heightfield
        const pebbles = [];
        for (let i = 0; i < 420; i++) {
          pebbles.push({
            x: Math.random() * size,
            y: Math.random() * size,
            r: 2.2 + Math.random() * 6.5,
            h: 0.45 + Math.random() * 0.55
          });
        }

        for (let y = 0; y < size; y++) {
          for (let x = 0; x < size; x++) {
            const hash = Math.sin(x * 17.13 + y * 61.89) * 35713.91;
            const grit = (hash - Math.floor(hash)) * 2.0 - 1.0;

            const hashCoarse = Math.sin(Math.floor(x / 3) * 41.2 + Math.floor(y / 3) * 19.7) * 18421.3;
            const clod = (hashCoarse - Math.floor(hashCoarse)) * 2.0 - 1.0;

            let h = grit * 0.35 + clod * 0.3;

            for (let p = 0; p < pebbles.length; p++) {
              const pb = pebbles[p];
              let dx = Math.abs(x - pb.x);
              let dy = Math.abs(y - pb.y);
              if (dx > size * 0.5) dx = size - dx;
              if (dy > size * 0.5) dy = size - dy;
              const d = Math.hypot(dx, dy);
              if (d < pb.r) {
                // Faceted angular pebble dome
                h += Math.cos((d / pb.r) * Math.PI * 0.5) * pb.h;
              }
            }

            heightField[y * size + x] = h;

            const idx = (y * size + x) * 4;
            const rVal = THREE.MathUtils.clamp(Math.floor(215 - h * 45), 110, 248);
            rImg.data[idx] = rVal;
            rImg.data[idx + 1] = rVal;
            rImg.data[idx + 2] = rVal;
            rImg.data[idx + 3] = 255;
          }
        }
        rCtx.putImageData(rImg, 0, 0);

        const normalCanvas = this._heightToNormalCanvas(heightField, size, 3.2);
        const normalMap = new THREE.CanvasTexture(normalCanvas);
        normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
        normalMap.repeat.set(3, 3);

        const roughnessMap = new THREE.CanvasTexture(roughCanvas);
        roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
        roughnessMap.repeat.set(3, 3);

        return { normalMap, roughnessMap };
      }
    }

    /**
     * ============================================================================
     * 2. CARVED LOW-POLY ROCKS SYSTEM (`CarvedRockSystem`)
     *    - Geometrically carved boulders with deep Voronoi cavities, chiseled
     *      concavities, bevel-split fracture planes, and flat-shaded facets.
     *    - Completely immune to wind (static heavy stone), with tactile impact
     *      sparks & stone dust puffs when clicked/touched.
     * ============================================================================
     */
    class CarvedRockSystem {
      constructor(archetype = 'crag') {
        this.archetype = archetype; // 'crag' | 'monolith' | 'mossy'
        this.group = new THREE.Group();
        this.group.name = `CarvedRock_${archetype}`;

        const { normalMap, roughnessMap } = ProceduralEnvTextures.createRockMaps();
        this.material = new THREE.MeshStandardMaterial({
          vertexColors: true,
          normalMap: normalMap,
          normalScale: new THREE.Vector2(1.55, 1.55),
          roughnessMap: roughnessMap,
          roughness: 0.88,
          metalness: 0.04,
          flatShading: true
        });

        this.sparks = [];
        this.sparkGroup = new THREE.Group();
        this.group.add(this.sparkGroup);

        this._buildCarvedRockMesh();
      }

      _buildCarvedRockMesh() {
        // Subdivide Icosahedron (detail 2 = 320 crisp facets) for deep geometric carving
        const baseGeo = new THREE.IcosahedronGeometry(1.0, 2);
        const nonIndexed = baseGeo.toNonIndexed();
        const pos = nonIndexed.attributes.position;
        const vertexCount = pos.count;

        // Deterministic Voronoi cavity seeds carved directly into the rock volume
        const cavities = [];
        const seedOffset = this.archetype === 'crag' ? 11 : this.archetype === 'monolith' ? 37 : 73;
        const cavityCount = this.archetype === 'mossy' ? 14 : 11;

        for (let i = 0; i < cavityCount; i++) {
          const a1 = ((i * 137.5 + seedOffset) % 360) * (Math.PI / 180);
          const yDir = -0.35 + ((i * 0.29 + seedOffset * 0.03) % 1.15);
          const dir = new THREE.Vector3(Math.cos(a1), yDir, Math.sin(a1)).normalize();
          cavities.push({
            dir,
            radius: 0.42 + (i % 4) * 0.12,
            depth: 0.24 + (i % 3) * 0.09
          });
        }

        // Sharp planar cleave cuts (chiseled rock faces)
        const cleavePlanes = [
          { n: new THREE.Vector3(0.75, 0.45, 0.48).normalize(), dist: 0.76 },
          { n: new THREE.Vector3(-0.68, 0.35, -0.62).normalize(), dist: 0.74 },
          { n: new THREE.Vector3(0.15, -0.88, 0.44).normalize(), dist: 0.58 },
          { n: new THREE.Vector3(-0.42, 0.78, 0.46).normalize(), dist: 0.78 }
        ];

        const carveVertex = (vx, vy, vz) => {
          const p = new THREE.Vector3(vx, vy, vz);
          const dir = p.clone().normalize();

          // Base boulder silhouette proportions per archetype
          if (this.archetype === 'monolith') {
            p.x *= 0.78 + Math.sin(dir.y * 3.2) * 0.14;
            p.y *= 1.65;
            p.z *= 0.72 + Math.cos(dir.y * 2.8) * 0.14;
          } else if (this.archetype === 'mossy') {
            p.x *= 1.38;
            p.y *= 0.82;
            p.z *= 1.24;
          } else {
            // Chiseled Crag Boulder
            p.x *= 1.18;
            p.y *= 1.05;
            p.z *= 1.08;
          }

          // 1. Planar bevel-split cuts for sharp chiseled facets
          for (let c = 0; c < cleavePlanes.length; c++) {
            const cp = cleavePlanes[c];
            const d = p.dot(cp.n);
            if (d > cp.dist) {
              p.addScaledVector(cp.n, -(d - cp.dist) * 0.82);
            }
          }

          // 2. Deep inward Voronoi concavities (dents carved inside the rock)
          let totalDent = 0;
          for (let k = 0; k < cavities.length; k++) {
            const cav = cavities[k];
            const angDist = dir.distanceTo(cav.dir);
            if (angDist < cav.radius) {
              const t = 1.0 - angDist / cav.radius;
              // Crisp angular bowl indent
              const indent = Math.pow(t, 1.45) * cav.depth;
              totalDent += indent;
            }
          }
          p.addScaledVector(dir, -totalDent);

          // 3. Stratified horizontal/diagonal rock ledges & angular crag ridges
          const strata = Math.sin(p.y * 7.5 + p.x * 3.2 + seedOffset) * 0.055;
          const angularJitter = Math.cos(dir.x * 9.0 + dir.z * 8.0 + seedOffset) * 0.045;
          p.addScaledVector(dir, strata + angularJitter);

          // Flatten bottom slightly so rock sits solidly
          if (p.y < -0.55) {
            p.y = -0.55 + (p.y + 0.55) * 0.25;
          }
          // Shift upward so bottom rests cleanly at y = 0
          p.y += 0.58;

          return { pos: p, dentAmount: totalDent };
        };

        const positions = new Float32Array(vertexCount * 3);
        const normals = new Float32Array(vertexCount * 3);
        const colors = new Float32Array(vertexCount * 3);
        const uvs = new Float32Array(vertexCount * 2);

        // Stone color palettes
        const palettes = {
          crag: {
            deepDent: new THREE.Color('#2d3138'),
            midStone: new THREE.Color('#646b75'),
            ridgeHighlight: new THREE.Color('#9ca3af'),
            moss: new THREE.Color('#4d6b34')
          },
          monolith: {
            deepDent: new THREE.Color('#272932'),
            midStone: new THREE.Color('#525866'),
            ridgeHighlight: new THREE.Color('#8b93a4'),
            moss: new THREE.Color('#3f5c38')
          },
          mossy: {
            deepDent: new THREE.Color('#302d29'),
            midStone: new THREE.Color('#6e685f'),
            ridgeHighlight: new THREE.Color('#a39b8e'),
            moss: new THREE.Color('#4c7c2b')
          }
        };
        const pal = palettes[this.archetype] || palettes.crag;
        const vA = new THREE.Vector3();
        const vB = new THREE.Vector3();
        const vC = new THREE.Vector3();
        const e1 = new THREE.Vector3();
        const e2 = new THREE.Vector3();
        const fNorm = new THREE.Vector3();
        const tmpCol = new THREE.Color();

        for (let i = 0; i < vertexCount; i += 3) {
          const r0 = carveVertex(pos.getX(i), pos.getY(i), pos.getZ(i));
          const r1 = carveVertex(pos.getX(i + 1), pos.getY(i + 1), pos.getZ(i + 1));
          const r2 = carveVertex(pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2));

          vA.copy(r0.pos);
          vB.copy(r1.pos);
          vC.copy(r2.pos);

          e1.subVectors(vB, vA);
          e2.subVectors(vC, vA);
          fNorm.crossVectors(e1, e2).normalize();

          const verts = [r0, r1, r2];
          for (let k = 0; k < 3; k++) {
            const idx = i + k;
            const vp = verts[k].pos;
            const dent = verts[k].dentAmount;

            positions[idx * 3] = vp.x;
            positions[idx * 3 + 1] = vp.y;
            positions[idx * 3 + 2] = vp.z;

            normals[idx * 3] = fNorm.x;
            normals[idx * 3 + 1] = fNorm.y;
            normals[idx * 3 + 2] = fNorm.z;

            // Triplanar-style UVs so grain never stretches across carved dents
            uvs[idx * 2] = (vp.x + vp.z) * 0.75;
            uvs[idx * 2 + 1] = (vp.y + vp.z * 0.5) * 0.75;

            // Ambient occlusion inside carved dents + bright chiseled ridges
            const dentAO = THREE.MathUtils.clamp(dent / 0.34, 0, 1);
            const ridgeLight = THREE.MathUtils.clamp(fNorm.y * 0.4 + 0.5, 0, 1);

            tmpCol.copy(pal.midStone).lerp(pal.ridgeHighlight, ridgeLight * 0.55);
            tmpCol.lerp(pal.deepDent, dentAO * 0.85);

            // Upward-facing facets on 'mossy' rock (and crevices on others) get low-poly moss
            const mossThreshold = this.archetype === 'mossy' ? 0.52 : 0.82;
            if (fNorm.y > mossThreshold && dentAO < 0.55) {
              const mossBlend = THREE.MathUtils.clamp((fNorm.y - mossThreshold) / (1.0 - mossThreshold), 0, 1);
              tmpCol.lerp(pal.moss, mossBlend * (this.archetype === 'mossy' ? 0.88 : 0.45));
            }

            colors[idx * 3] = tmpCol.r;
            colors[idx * 3 + 1] = tmpCol.g;
            colors[idx * 3 + 2] = tmpCol.b;
          }
        }

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));

        this.mesh = new THREE.Mesh(geo, this.material);
        this.mesh.castShadow = true;
        this.mesh.receiveShadow = true;
        this.group.add(this.mesh);
      }

      /**
       * Rocks do NOT move in the wind or when touched; instead, striking/touching
       * them emits crisp stone chips & mineral sparks from the impact point.
       */
      triggerStoneImpact(worldPoint) {
        const localPt = this.group.worldToLocal(worldPoint.clone());
        for (let i = 0; i < 8; i++) {
          if (this.sparks.length > 60) break;
          const isSpark = i < 4;
          const geo = new THREE.TetrahedronGeometry(isSpark ? 0.016 : 0.024, 0);
          const mat = new THREE.MeshStandardMaterial({
            color: isSpark ? 0xfbbf24 : 0x94a3b8,
            emissive: isSpark ? 0xf59e0b : 0x000000,
            emissiveIntensity: isSpark ? 1.4 : 0,
            roughness: 0.7,
            flatShading: true
          });
          const m = new THREE.Mesh(geo, mat);
          m.position.copy(localPt);
          this.sparkGroup.add(m);

          const ang = Math.random() * Math.PI * 2;
          const spd = 0.8 + Math.random() * 1.4;
          this.sparks.push({
            mesh: m,
            vel: new THREE.Vector3(Math.cos(ang) * spd, 1.1 + Math.random() * 1.4, Math.sin(ang) * spd),
            life: 0.65 + Math.random() * 0.35
          });
        }
      }

      update(dt) {
        // Notice: Rock mesh itself NEVER moves in wind or touch! Only impact chips animate.
        for (let i = this.sparks.length - 1; i >= 0; i--) {
          const s = this.sparks[i];
          s.life -= dt;
          s.vel.y -= 9.8 * dt;
          s.mesh.position.addScaledVector(s.vel, dt);
          s.mesh.rotation.x += 12 * dt;
          s.mesh.rotation.y += 9 * dt;
          if (s.life <= 0) {
            this.sparkGroup.remove(s.mesh);
            s.mesh.geometry.dispose();
            s.mesh.material.dispose();
            this.sparks.splice(i, 1);
          }
        }
      }
    }

    /**
     * ============================================================================
     * 3. WIND-DRIVEN BUSHES & WILDFLOWERS SYSTEM (`FoliagePropSystem`)
     *    - Layered Forest Bushes: serrated, diamond-faceted low-poly leaves with
     *      deep inner-canopy ambient occlusion & crisp sunlit tips.
     *    - Wildflower Clusters: Golden Marigolds, Violet Bellflowers, and Meadow
     *      Sage spikes with faceted petals, stems, and basal leaves.
     *    - Continuously sways in multi-layered wind waves + bends away from touch
     *      with spring-damped recovery and drifting flower petals.
     * ============================================================================
     */
    class FoliagePropSystem {
      constructor(archetype = 'bush') {
        this.archetype = archetype; // 'bush' | 'wildflowers'
        this.group = new THREE.Group();
        this.group.name = `FoliageProp_${archetype}`;

        this.touchOffset = new THREE.Vector2(0, 0);
        this.touchVel = new THREE.Vector2(0, 0);
        this.petalTimer = 0;

        this.uniforms = {
          uTime: { value: 0 },
          uWindStrength: { value: 1.0 },
          uTouchBend: { value: new THREE.Vector2(0, 0) }
        };

        const { normalMap, roughnessMap } = ProceduralEnvTextures.createFoliageMaps();
        this.material = new THREE.MeshStandardMaterial({
          vertexColors: true,
          normalMap: normalMap,
          normalScale: new THREE.Vector2(1.25, 1.25),
          roughnessMap: roughnessMap,
          roughness: 0.66,
          metalness: 0.02,
          side: THREE.DoubleSide,
          flatShading: true
        });

        this._injectWindAndTouchShader(this.material);

        this.petals = [];
        this.petalGroup = new THREE.Group();
        this.group.add(this.petalGroup);

        this._buildFloraGeometry();
      }

      _injectWindAndTouchShader(material) {
        material.onBeforeCompile = (shader) => {
          Object.assign(shader.uniforms, this.uniforms);

          shader.vertexShader = shader.vertexShader
            .replace(
              '#include <common>',
              `
              #include <common>
              attribute vec2 aSwayMeta; // x = height flexibility, y = phase seed
              uniform float uTime;
              uniform float uWindStrength;
              uniform vec2 uTouchBend;
              `
            )
            .replace(
              '#include <begin_vertex>',
              `
              #include <begin_vertex>
              float flex = aSwayMeta.x;
              float phase = aSwayMeta.y;

              // Multi-layered organic wind waves + rapid leaf tip flutter
              float gust1 = sin(uTime * 2.1 + phase + transformed.x * 1.8) * 0.14 + 0.05;
              float gust2 = cos(uTime * 1.65 - phase * 0.7 + transformed.z * 1.9) * 0.10;
              float flutter = sin(uTime * 9.5 + phase * 3.1 + transformed.y * 7.0) * 0.024;

              vec2 windDisp = vec2(gust1 + flutter, gust2 - flutter * 0.6) * uWindStrength * flex;
              vec2 touchDisp = uTouchBend * flex * 1.15;

              transformed.xz += windDisp + touchDisp;
              float totalBend = length(windDisp + touchDisp);
              transformed.y -= min(transformed.y * 0.35, totalBend * totalBend * 0.25);
              `
            );
        };
      }

      /**
       * Appends a serrated, V-folded 4-triangle low-poly leaf card with crisp midrib crease.
       */
      _appendSerratedLeaf(data, basePos, yaw, pitch, roll, length, width, cBase, cTip, phaseSeed) {
        const quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ'));
        const halfW = width * 0.5;
        const midY = length * 0.48;
        const creaseZ = width * 0.16;

        // 5 vertices forming a folded serrated diamond leaf (4 crisp flat triangles)
        const v0 = new THREE.Vector3(0, 0, 0);                        // Stem base
        const v1 = new THREE.Vector3(-halfW, midY, -creaseZ * 0.4);   // Left lobe
        const v2 = new THREE.Vector3(0, midY * 1.04, creaseZ);        // Raised central midrib
        const v3 = new THREE.Vector3(halfW, midY, -creaseZ * 0.4);    // Right lobe
        const v4 = new THREE.Vector3(0, length, -length * 0.16);      // Drooping pointed tip

        const localPts = [v0, v1, v2, v3, v4].map((v) => v.applyQuaternion(quat).add(basePos));
        const localCols = [cBase, cBase.clone().lerp(cTip, 0.55), cBase.clone().lerp(cTip, 0.65), cBase.clone().lerp(cTip, 0.55), cTip];
        const localUvs = [
          [0.5, 0.0],
          [0.0, 0.5],
          [0.5, 0.5],
          [1.0, 0.5],
          [0.5, 1.0]
        ];

        const tris = [
          [0, 1, 2],
          [0, 2, 3],
          [1, 4, 2],
          [2, 4, 3]
        ];

        const e1 = new THREE.Vector3();
        const e2 = new THREE.Vector3();
        const fNorm = new THREE.Vector3();

        for (let t = 0; t < tris.length; t++) {
          const [ia, ib, ic] = tris[t];
          const pA = localPts[ia];
          const pB = localPts[ib];
          const pC = localPts[ic];

          e1.subVectors(pB, pA);
          e2.subVectors(pC, pA);
          fNorm.crossVectors(e1, e2).normalize();

          const triVerts = [ia, ib, ic];
          for (let k = 0; k < 3; k++) {
            const vi = triVerts[k];
            const pt = localPts[vi];
            const col = localCols[vi];
            const uv = localUvs[vi];

            data.positions.push(pt.x, pt.y, pt.z);
            data.normals.push(fNorm.x, fNorm.y, fNorm.z);
            data.colors.push(col.r, col.g, col.b);
            data.uvs.push(uv[0], uv[1]);
            data.swayMeta.push(Math.max(0.05, Math.pow(pt.y, 1.25)), phaseSeed);
          }
        }
      }

      /**
       * Appends a faceted 3D low-poly stem segment + multi-petal blossom head.
       */
      _appendWildflower(data, rootPos, height, leanAngle, yaw, species, phaseSeed) {
        const stemColorBot = new THREE.Color('#23471b');
        const stemColorTop = new THREE.Color('#4c852c');
        const topPos = new THREE.Vector3(
          rootPos.x + Math.sin(leanAngle) * Math.cos(yaw) * height * 0.45,
          rootPos.y + Math.cos(leanAngle) * height,
          rootPos.z + Math.sin(leanAngle) * Math.sin(yaw) * height * 0.45
        );

        // Triangular prism stem (3 sides = crisp low-poly stalk)
        const rBot = 0.018;
        const rTop = 0.011;
        for (let s = 0; s < 3; s++) {
          const a0 = (s / 3) * Math.PI * 2;
          const a1 = ((s + 1) / 3) * Math.PI * 2;
          const b0 = new THREE.Vector3(rootPos.x + Math.cos(a0) * rBot, rootPos.y, rootPos.z + Math.sin(a0) * rBot);
          const b1 = new THREE.Vector3(rootPos.x + Math.cos(a1) * rBot, rootPos.y, rootPos.z + Math.sin(a1) * rBot);
          const t0 = new THREE.Vector3(topPos.x + Math.cos(a0) * rTop, topPos.y, topPos.z + Math.sin(a0) * rTop);
          const t1 = new THREE.Vector3(topPos.x + Math.cos(a1) * rTop, topPos.y, topPos.z + Math.sin(a1) * rTop);

          const quads = [
            [b0, b1, t0],
            [b1, t1, t0]
          ];
          const cols = [
            [stemColorBot, stemColorBot, stemColorTop],
            [stemColorBot, stemColorTop, stemColorTop]
          ];

          for (let q = 0; q < 2; q++) {
            const [pA, pB, pC] = quads[q];
            const n = new THREE.Vector3().subVectors(pB, pA).cross(new THREE.Vector3().subVectors(pC, pA)).normalize();
            for (let k = 0; k < 3; k++) {
              const p = quads[q][k];
              const c = cols[q][k];
              data.positions.push(p.x, p.y, p.z);
              data.normals.push(n.x, n.y, n.z);
              data.colors.push(c.r, c.g, c.b);
              data.uvs.push(0.5, p.y);
              data.swayMeta.push(Math.pow(p.y, 1.35), phaseSeed);
            }
          }
        }

        // Basal leaves around stem root
        for (let l = 0; l < 3; l++) {
          this._appendSerratedLeaf(
            data,
            rootPos.clone().add(new THREE.Vector3(0, 0.02, 0)),
            yaw + (l * Math.PI * 2) / 3,
            0.78,
            0,
            0.24,
            0.11,
            new THREE.Color('#1f4218'),
            new THREE.Color('#538f30'),
            phaseSeed
          );
        }

        // Blossom head per wildflower species
        if (species === 'marigold') {
          // Golden Marigold: two concentric rings of 6 angled petals + dark seed center
          const petalBase = new THREE.Color('#d97706');
          const petalTip = new THREE.Color('#fde047');
          for (let ring = 0; ring < 2; ring++) {
            const count = 6;
            for (let p = 0; p < count; p++) {
              const pYaw = yaw + (p / count) * Math.PI * 2 + ring * 0.52;
              const pPitch = ring === 0 ? 1.15 : 0.65;
              this._appendSerratedLeaf(
                data,
                topPos,
                pYaw,
                pPitch,
                0,
                ring === 0 ? 0.14 : 0.11,
                0.085,
                petalBase,
                petalTip,
                phaseSeed
              );
            }
          }
        } else if (species === 'bellflower') {
          // Violet Bellflower: drooping bell-shaped ring of 5 petals
          const bellBase = new THREE.Color('#4c1d95');
          const bellTip = new THREE.Color('#c084fc');
          for (let p = 0; p < 5; p++) {
            const pYaw = yaw + (p / 5) * Math.PI * 2;
            this._appendSerratedLeaf(
              data,
              topPos,
              pYaw,
              2.25,
              0,
              0.15,
              0.09,
              bellBase,
              bellTip,
              phaseSeed
            );
          }
        } else {
          // Meadow Sage / Lavender Spike: tiered vertical whorls of violet-blue florets
          const sageBase = new THREE.Color('#3730a3');
          const sageTip = new THREE.Color('#93c5fd');
          for (let tier = 0; tier < 4; tier++) {
            const tierPos = topPos.clone().add(new THREE.Vector3(0, -tier * 0.065, 0));
            for (let p = 0; p < 4; p++) {
              const pYaw = yaw + (p / 4) * Math.PI * 2 + tier * 0.75;
              this._appendSerratedLeaf(
                data,
                tierPos,
                pYaw,
                1.05,
                0,
                0.095 - tier * 0.008,
                0.065,
                sageBase,
                sageTip,
                phaseSeed
              );
            }
          }
        }
      }

      _buildFloraGeometry() {
        const data = { positions: [], normals: [], colors: [], uvs: [], swayMeta: [] };

        if (this.archetype === 'bush') {
          // --- LAYERED LOW-POLY FOREST BUSHES (2 lush shrubs side-by-side in cluster) ---
          const shrubs = [
            { center: new THREE.Vector3(-0.42, 0, 0.15), radius: 0.72, height: 0.88, seed: 1.2 },
            { center: new THREE.Vector3(0.48, 0, -0.14), radius: 0.62, height: 0.76, seed: 4.7 }
          ];

          const cInnerAO = new THREE.Color('#132d12'); // Dark shaded inner bush core
          const cMidLeaf = new THREE.Color('#2f6e24'); // Rich forest chlorophyll
          const cSunTip = new THREE.Color('#78bd3e');  // Sunlit outer serrated tips
          const cBerry = new THREE.Color('#dc2626');   // Occasional wild red berries

          shrubs.forEach((shrub) => {
            const leafCount = 95;
            for (let i = 0; i < leafCount; i++) {
              const layerT = i / leafCount; // 0 = bottom/inner, 1 = crown top/outer
              const theta = i * 2.39996 + shrub.seed; // Golden angle distribution
              const r = shrub.radius * (0.25 + 0.75 * Math.sin(layerT * Math.PI * 0.85));
              const y = 0.06 + layerT * shrub.height;

              const leafBase = new THREE.Vector3(
                shrub.center.x + Math.cos(theta) * r * 0.55,
                y * 0.82,
                shrub.center.z + Math.sin(theta) * r * 0.55
              );

              const pitch = THREE.MathUtils.lerp(1.25, 0.28, layerT) + Math.sin(i * 3.1) * 0.18;
              const leafLen = 0.28 + (1.0 - layerT * 0.35) * 0.16;
              const leafWid = leafLen * 0.58;

              const baseCol = cInnerAO.clone().lerp(cMidLeaf, layerT * 0.75);
              const tipCol = cMidLeaf.clone().lerp(cSunTip, 0.35 + layerT * 0.65);

              this._appendSerratedLeaf(
                data,
                leafBase,
                theta,
                pitch,
                Math.sin(i) * 0.25,
                leafLen,
                leafWid,
                baseCol,
                tipCol,
                shrub.seed + i * 0.13
              );

              // Add occasional low-poly red berry clusters on outer branches
              if (i % 14 === 0 && layerT > 0.35) {
                const berryPos = leafBase.clone().add(new THREE.Vector3(Math.cos(theta) * 0.18, 0.08, Math.sin(theta) * 0.18));
                this._appendSerratedLeaf(data, berryPos, theta, 0.8, 0, 0.075, 0.075, cBerry, cBerry, shrub.seed);
              }
            }
          });
        } else {
          // --- MULTI-SPECIES LOW-POLY WILDFLOWER MEADOW CLUSTER ---
          const speciesList = ['marigold', 'bellflower', 'sage'];
          const flowerCount = 26;

          for (let i = 0; i < flowerCount; i++) {
            const ang = i * 2.39996 + 0.4;
            const rad = Math.pow((i + 0.5) / flowerCount, 0.58) * 1.15;
            const rootPos = new THREE.Vector3(Math.cos(ang) * rad, 0, Math.sin(ang) * rad);
            const species = speciesList[i % speciesList.length];
            const height = 0.44 + ((i * 19) % 10) * 0.042;
            const lean = 0.12 + (rad / 1.15) * 0.36;

            this._appendWildflower(data, rootPos, height, lean, ang, species, i * 0.65 + 2.1);
          }
        }

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(data.positions, 3));
        geo.setAttribute('normal', new THREE.Float32BufferAttribute(data.normals, 3));
        geo.setAttribute('color', new THREE.Float32BufferAttribute(data.colors, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(data.uvs, 2));
        geo.setAttribute('aSwayMeta', new THREE.Float32BufferAttribute(data.swayMeta, 2));

        this.mesh = new THREE.Mesh(geo, this.material);
        this.mesh.castShadow = true;
        this.mesh.receiveShadow = true;
        this.mesh.frustumCulled = false;
        this.group.add(this.mesh);
      }

      /**
       * Bends bushes/flowers away from pointer contact and releases drifting petals/leaves.
       */
      applyTouch(worldPoint, pushDir) {
        const localPt = this.group.worldToLocal(worldPoint.clone());
        const dirX = pushDir ? pushDir.x : localPt.x;
        const dirZ = pushDir ? pushDir.z : localPt.z;
        const len = Math.hypot(dirX, dirZ) || 1.0;

        this.touchVel.x += (dirX / len) * 2.8;
        this.touchVel.y += (dirZ / len) * 2.8;

        if (this.petalTimer <= 0) {
          this.petalTimer = 0.14;
          const count = this.archetype === 'wildflowers' ? 4 : 3;
          const colors =
            this.archetype === 'wildflowers'
              ? [0xfde047, 0xc084fc, 0x93c5fd]
              : [0x65a30d, 0x84cc16, 0x3f6212];

          for (let i = 0; i < count; i++) {
            if (this.petals.length > 50) break;
            const pGeo = new THREE.BufferGeometry();
            pGeo.setAttribute(
              'position',
              new THREE.Float32BufferAttribute([0, 0.03, 0, -0.024, 0, 0, 0.024, 0, 0, 0, -0.03, 0.008], 3)
            );
            pGeo.setIndex([0, 1, 2, 1, 3, 2]);
            pGeo.computeVertexNormals();

            const pMat = new THREE.MeshStandardMaterial({
              color: colors[i % colors.length],
              roughness: 0.6,
              side: THREE.DoubleSide,
              flatShading: true
            });
            const m = new THREE.Mesh(pGeo, pMat);
            m.position.set(
              localPt.x + (Math.random() - 0.5) * 0.45,
              0.35 + Math.random() * 0.45,
              localPt.z + (Math.random() - 0.5) * 0.45
            );
            this.petalGroup.add(m);

            this.petals.push({
              mesh: m,
              vel: new THREE.Vector3((Math.random() - 0.5) * 0.6, -0.25 - Math.random() * 0.25, (Math.random() - 0.5) * 0.6),
              rot: new THREE.Vector3(Math.random() * 6, Math.random() * 6, Math.random() * 6),
              life: 2.2
            });
          }
        }
      }

      update(dt, elapsed, windStrength) {
        this.uniforms.uTime.value = elapsed;
        this.uniforms.uWindStrength.value = windStrength;
        this.petalTimer = Math.max(0, this.petalTimer - dt);

        // Spring-damper recovery for tactile stem/foliage bend
        const stiffness = 34.0;
        const damping = 5.2;
        const ax = -stiffness * this.touchOffset.x - damping * this.touchVel.x;
        const az = -stiffness * this.touchOffset.y - damping * this.touchVel.y;

        this.touchVel.x += ax * dt;
        this.touchVel.y += az * dt;
        this.touchOffset.x += this.touchVel.x * dt;
        this.touchOffset.y += this.touchVel.y * dt;

        this.uniforms.uTouchBend.value.copy(this.touchOffset);

        for (let i = this.petals.length - 1; i >= 0; i--) {
          const p = this.petals[i];
          p.life -= dt;
          p.mesh.position.x += (p.vel.x + Math.sin(elapsed * 4.0 + i) * 0.35 * windStrength) * dt;
          p.mesh.position.y += p.vel.y * dt;
          p.mesh.position.z += (p.vel.z + Math.cos(elapsed * 3.3 + i) * 0.35 * windStrength) * dt;
          p.mesh.rotation.x += p.rot.x * dt;
          p.mesh.rotation.y += p.rot.y * dt;

          if (p.life <= 0 || p.mesh.position.y < 0.0) {
            this.petalGroup.remove(p.mesh);
            p.mesh.geometry.dispose();
            p.mesh.material.dispose();
            this.petals.splice(i, 1);
          }
        }
      }
    }

    /**
     * ============================================================================
     * 4. INTERACTIVE DIRT ROAD PAVEMENT SYSTEM (`DirtRoadSystem`)
     *    - Thick low-poly compacted dirt road slab with wagon wheel ruts, center
     *      crown, rough irregular edges, and 3D low-poly gravel pebbles.
     *    - Walking/moving across the road presses subtle, persistent boot footprints
     *      into the dirt vertices, darkens compacted soil troughs, and kicks up
     *      fine airborne dirt dust clouds & tiny scattered dirt pebbles.
     * ============================================================================
     */
    class DirtRoadSystem {
      constructor(options = {}) {
        this.width = options.width || 3.4;
        this.length = options.length || 5.4;
        this.segX = options.segX || 34;
        this.segZ = options.segZ || 52;
        this.thickness = 0.34;

        this.cols = this.segX + 1;
        this.rows = this.segZ + 1;
        this.vertexCount = this.cols * this.rows;

        this.restHeights = new Float32Array(this.vertexCount);
        this.heights = new Float32Array(this.vertexCount);
        this.footprintDepth = new Float32Array(this.vertexCount); // [0..1] compacted bootprint state

        this.group = new THREE.Group();
        this.group.name = 'IsolatedDirtRoadPavement';

        this.cShoulderDry = new THREE.Color('#9a7d56');   // Dry sandy road shoulder
        this.cDirtBase = new THREE.Color('#735738');      // Packed earthen road surface
        this.cRutCompacted = new THREE.Color('#4f3922');  // Darker compacted wheel rut & bootprint trough

        const { normalMap, roughnessMap } = ProceduralEnvTextures.createDirtRoadMaps();
        this.material = new THREE.MeshStandardMaterial({
          vertexColors: true,
          normalMap: normalMap,
          normalScale: new THREE.Vector2(1.45, 1.45),
          roughnessMap: roughnessMap,
          roughness: 0.90,
          metalness: 0.02,
          flatShading: true
        });

        this.dustParticles = [];
        this.pebbleParticles = [];
        this.fxGroup = new THREE.Group();
        this.group.add(this.fxGroup);

        this._initRoadHeightfield();
        this._buildRoadMeshes();
        this._scatterStaticRoadPebbles();
      }

      _initRoadHeightfield() {
        const halfW = this.width * 0.5;
        const halfL = this.length * 0.5;

        for (let r = 0; r < this.rows; r++) {
          const z = (r / this.segZ) * this.length - halfL;
          for (let c = 0; c < this.cols; c++) {
            const x = (c / this.segX) * this.width - halfW;
            const idx = r * this.cols + c;

            // Gentle center crown + twin wagon wheel ruts at x = ±0.68m
            const normX = Math.abs(x) / halfW;
            const crown = (1.0 - normX * normX) * 0.065;
            const rutLeft = Math.exp(-Math.pow((x + 0.68) / 0.28, 2)) * 0.048;
            const rutRight = Math.exp(-Math.pow((x - 0.68) / 0.28, 2)) * 0.048;

            // Natural low-poly terrain undulation & coarse soil facets
            const undulation = Math.sin(z * 1.3 + x * 0.7) * 0.024 + Math.cos(x * 5.7 + z * 6.3) * 0.011;
            const edgeTaper = normX > 0.85 ? ((normX - 0.85) / 0.15) * -0.055 : 0;

            const h = 0.14 + crown - rutLeft - rutRight + undulation + edgeTaper;
            this.restHeights[idx] = h;
            this.heights[idx] = h;
            this.footprintDepth[idx] = 0.0;
          }
        }
      }

      _buildRoadMeshes() {
        const topTriCount = this.segX * this.segZ * 2;
        const topGeo = new THREE.BufferGeometry();
        topGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(topTriCount * 9), 3));
        topGeo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(topTriCount * 9), 3));
        topGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(topTriCount * 9), 3));
        topGeo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(topTriCount * 6), 2));

        this.topMesh = new THREE.Mesh(topGeo, this.material);
        this.topMesh.castShadow = true;
        this.topMesh.receiveShadow = true;
        this.group.add(this.topMesh);

        // Faceted earthen cross-section side skirts
        const skirtSegs = (this.segX + this.segZ) * 2;
        const skirtTriCount = skirtSegs * 2 + 2;
        const skirtGeo = new THREE.BufferGeometry();
        skirtGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(skirtTriCount * 9), 3));
        skirtGeo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(skirtTriCount * 9), 3));

        this.skirtMaterial = new THREE.MeshStandardMaterial({
          color: '#46331f',
          roughness: 0.94,
          flatShading: true
        });
        this.skirtMesh = new THREE.Mesh(skirtGeo, this.skirtMaterial);
        this.skirtMesh.castShadow = true;
        this.skirtMesh.receiveShadow = true;
        this.group.add(this.skirtMesh);

        this.syncGeometry();
      }

      /**
       * Embeds 55 crisp 3D low-poly gravel pebbles along the wheel ruts & road shoulders.
       */
      _scatterStaticRoadPebbles() {
        const pebbleGroup = new THREE.Group();
        const halfW = this.width * 0.5;
        const halfL = this.length * 0.5;

        for (let i = 0; i < 55; i++) {
          const x = (Math.random() - 0.5) * (this.width * 0.92);
          const z = (Math.random() - 0.5) * (this.length * 0.94);
          const y = this.sampleHeightAtLocal(x, z);

          const pGeo = new THREE.DodecahedronGeometry(0.025 + Math.random() * 0.032, 0);
          pGeo.scale(1.2, 0.58, 0.95);
          const pMat = new THREE.MeshStandardMaterial({
            color: Math.random() > 0.45 ? 0x78716c : 0x57534e,
            roughness: 0.9,
            flatShading: true
          });
          const m = new THREE.Mesh(pGeo, pMat);
          m.position.set(x, y - 0.004, z);
          m.rotation.set(Math.random() * 0.4, Math.random() * Math.PI * 2, Math.random() * 0.4);
          m.castShadow = true;
          m.receiveShadow = true;
          pebbleGroup.add(m);
        }
        this.group.add(pebbleGroup);
      }

      syncGeometry() {
        const posAttr = this.topMesh.geometry.attributes.position;
        const normAttr = this.topMesh.geometry.attributes.normal;
        const colAttr = this.topMesh.geometry.attributes.color;
        const uvAttr = this.topMesh.geometry.attributes.uv;

        const pArr = posAttr.array;
        const nArr = normAttr.array;
        const cArr = colAttr.array;
        const uvArr = uvAttr.array;

        const dx = this.width / this.segX;
        const dz = this.length / this.segZ;
        const halfW = this.width * 0.5;
        const halfL = this.length * 0.5;

        const vA = new THREE.Vector3();
        const vB = new THREE.Vector3();
        const vC = new THREE.Vector3();
        const vD = new THREE.Vector3();
        const e1 = new THREE.Vector3();
        const e2 = new THREE.Vector3();
        const fNorm = new THREE.Vector3();
        const tmpCol = new THREE.Color();

        let vPtr = 0;
        let uvPtr = 0;

        for (let r = 0; r < this.segZ; r++) {
          const z0 = -halfL + r * dz;
          const z1 = z0 + dz;
          const v0 = r / this.segZ;
          const v1 = (r + 1) / this.segZ;

          for (let c = 0; c < this.segX; c++) {
            const x0 = -halfW + c * dx;
            const x1 = x0 + dx;
            const u0 = c / this.segX;
            const u1 = (c + 1) / this.segX;

            const i00 = r * this.cols + c;
            const i10 = i00 + 1;
            const i01 = (r + 1) * this.cols + c;
            const i11 = i01 + 1;

            const h00 = this.heights[i00];
            const h10 = this.heights[i10];
            const h01 = this.heights[i01];
            const h11 = this.heights[i11];

            vA.set(x0, h00, z0);
            vB.set(x0, h01, z1);
            vC.set(x1, h10, z0);
            vD.set(x1, h11, z1);

            const flip = ((r + c) & 1) === 1;
            if (!flip) {
              e1.subVectors(vB, vA); e2.subVectors(vC, vA); fNorm.crossVectors(e1, e2).normalize();
              this._emitVert(pArr, nArr, cArr, uvArr, vPtr, uvPtr, vA, fNorm, u0, v0, x0, h00, this.footprintDepth[i00], tmpCol);
              this._emitVert(pArr, nArr, cArr, uvArr, vPtr + 3, uvPtr + 2, vB, fNorm, u0, v1, x0, h01, this.footprintDepth[i01], tmpCol);
              this._emitVert(pArr, nArr, cArr, uvArr, vPtr + 6, uvPtr + 4, vC, fNorm, u1, v0, x1, h10, this.footprintDepth[i10], tmpCol);

              e1.subVectors(vB, vC); e2.subVectors(vD, vC); fNorm.crossVectors(e1, e2).normalize();
              this._emitVert(pArr, nArr, cArr, uvArr, vPtr + 9, uvPtr + 6, vC, fNorm, u1, v0, x1, h10, this.footprintDepth[i10], tmpCol);
              this._emitVert(pArr, nArr, cArr, uvArr, vPtr + 12, uvPtr + 8, vB, fNorm, u0, v1, x0, h01, this.footprintDepth[i01], tmpCol);
              this._emitVert(pArr, nArr, cArr, uvArr, vPtr + 15, uvPtr + 10, vD, fNorm, u1, v1, x1, h11, this.footprintDepth[i11], tmpCol);
            } else {
              e1.subVectors(vB, vA); e2.subVectors(vD, vA); fNorm.crossVectors(e1, e2).normalize();
              this._emitVert(pArr, nArr, cArr, uvArr, vPtr, uvPtr, vA, fNorm, u0, v0, x0, h00, this.footprintDepth[i00], tmpCol);
              this._emitVert(pArr, nArr, cArr, uvArr, vPtr + 3, uvPtr + 2, vB, fNorm, u0, v1, x0, h01, this.footprintDepth[i01], tmpCol);
              this._emitVert(pArr, nArr, cArr, uvArr, vPtr + 6, uvPtr + 4, vD, fNorm, u1, v1, x1, h11, this.footprintDepth[i11], tmpCol);

              e1.subVectors(vD, vA); e2.subVectors(vC, vA); fNorm.crossVectors(e1, e2).normalize();
              this._emitVert(pArr, nArr, cArr, uvArr, vPtr + 9, uvPtr + 6, vA, fNorm, u0, v0, x0, h00, this.footprintDepth[i00], tmpCol);
              this._emitVert(pArr, nArr, cArr, uvArr, vPtr + 12, uvPtr + 8, vD, fNorm, u1, v1, x1, h11, this.footprintDepth[i11], tmpCol);
              this._emitVert(pArr, nArr, cArr, uvArr, vPtr + 15, uvPtr + 10, vC, fNorm, u1, v0, x1, h10, this.footprintDepth[i10], tmpCol);
            }

            vPtr += 18;
            uvPtr += 12;
          }
        }

        posAttr.needsUpdate = true;
        normAttr.needsUpdate = true;
        colAttr.needsUpdate = true;
        uvAttr.needsUpdate = true;

        this._syncSideSkirts();
      }

      _emitVert(pArr, nArr, cArr, uvArr, pIdx, uvIdx, pos, norm, u, v, x, h, footDepth, tmpCol) {
        pArr[pIdx] = pos.x; pArr[pIdx + 1] = pos.y; pArr[pIdx + 2] = pos.z;
        nArr[pIdx] = norm.x; nArr[pIdx + 1] = norm.y; nArr[pIdx + 2] = norm.z;
        uvArr[uvIdx] = u; uvArr[uvIdx + 1] = v;

        // Dry dusty edges -> packed dirt road -> darker wheel ruts & compacted footprints
        const edgeRatio = THREE.MathUtils.clamp(Math.abs(x) / (this.width * 0.5), 0, 1);
        tmpCol.copy(this.cDirtBase).lerp(this.cShoulderDry, Math.pow(edgeRatio, 1.8) * 0.85);

        const rutFactor = THREE.MathUtils.clamp((0.15 - h) / 0.08, 0, 1);
        tmpCol.lerp(this.cRutCompacted, rutFactor * 0.55);

        if (footDepth > 0.01) {
          tmpCol.lerp(this.cRutCompacted, Math.min(0.92, footDepth * 0.92));
        }

        cArr[pIdx] = tmpCol.r;
        cArr[pIdx + 1] = tmpCol.g;
        cArr[pIdx + 2] = tmpCol.b;
      }

      _syncSideSkirts() {
        const sPos = this.skirtMesh.geometry.attributes.position;
        const sNorm = this.skirtMesh.geometry.attributes.normal;
        const pArr = sPos.array;
        const nArr = sNorm.array;

        const halfW = this.width * 0.5;
        const halfL = this.length * 0.5;
        const dx = this.width / this.segX;
        const dz = this.length / this.segZ;
        const yBot = -this.thickness;

        let ptr = 0;
        const emitQuad = (x0, y0, z0, x1, y1, z1, nx, ny, nz) => {
          pArr[ptr] = x0; pArr[ptr + 1] = y0; pArr[ptr + 2] = z0;
          pArr[ptr + 3] = x0; pArr[ptr + 4] = yBot; pArr[ptr + 5] = z0;
          pArr[ptr + 6] = x1; pArr[ptr + 7] = y0; pArr[ptr + 8] = z1;

          pArr[ptr + 9] = x1; pArr[ptr + 10] = y0; pArr[ptr + 11] = z1;
          pArr[ptr + 12] = x0; pArr[ptr + 13] = yBot; pArr[ptr + 14] = z0;
          pArr[ptr + 15] = x1; pArr[ptr + 16] = yBot; pArr[ptr + 17] = z1;

          for (let k = 0; k < 18; k += 3) {
            nArr[ptr + k] = nx; nArr[ptr + k + 1] = ny; nArr[ptr + k + 2] = nz;
          }
          ptr += 18;
        };

        for (let c = 0; c < this.segX; c++) {
          const x0 = -halfW + c * dx;
          emitQuad(x0, this.heights[this.segZ * this.cols + c], halfL, x0 + dx, this.heights[this.segZ * this.cols + c + 1], halfL, 0, 0, 1);
        }
        for (let c = 0; c < this.segX; c++) {
          const x0 = halfW - c * dx;
          emitQuad(x0, this.heights[this.segX - c], -halfL, x0 - dx, this.heights[this.segX - c - 1], -halfL, 0, 0, -1);
        }
        for (let r = 0; r < this.segZ; r++) {
          const z0 = halfL - r * dz;
          emitQuad(halfW, this.heights[(this.segZ - r) * this.cols + this.segX], z0, halfW, this.heights[(this.segZ - r - 1) * this.cols + this.segX], z0 - dz, 1, 0, 0);
        }
        for (let r = 0; r < this.segZ; r++) {
          const z0 = -halfL + r * dz;
          emitQuad(-halfW, this.heights[r * this.cols], z0, -halfW, this.heights[(r + 1) * this.cols], z0 + dz, -1, 0, 0);
        }

        // Bottom cap
        pArr[ptr] = -halfW; pArr[ptr + 1] = yBot; pArr[ptr + 2] = -halfL;
        pArr[ptr + 3] = halfW; pArr[ptr + 4] = yBot; pArr[ptr + 5] = -halfL;
        pArr[ptr + 6] = -halfW; pArr[ptr + 7] = yBot; pArr[ptr + 8] = halfL;

        pArr[ptr + 9] = halfW; pArr[ptr + 10] = yBot; pArr[ptr + 11] = -halfL;
        pArr[ptr + 12] = halfW; pArr[ptr + 13] = yBot; pArr[ptr + 14] = halfL;
        pArr[ptr + 15] = -halfW; pArr[ptr + 16] = yBot; pArr[ptr + 17] = halfL;

        for (let k = 0; k < 18; k += 3) {
          nArr[ptr + k] = 0; nArr[ptr + k + 1] = -1; nArr[ptr + k + 2] = 0;
        }

        sPos.needsUpdate = true;
        sNorm.needsUpdate = true;
      }

      sampleHeightAtLocal(lx, lz) {
        const u = THREE.MathUtils.clamp(lx / this.width + 0.5, 0, 1);
        const v = THREE.MathUtils.clamp(lz / this.length + 0.5, 0, 1);
        const fc = u * this.segX;
        const fr = v * this.segZ;
        const c0 = Math.min(this.segX - 1, Math.floor(fc));
        const r0 = Math.min(this.segZ - 1, Math.floor(fr));
        const tx = fc - c0;
        const tz = fr - r0;

        const h00 = this.heights[r0 * this.cols + c0];
        const h10 = this.heights[r0 * this.cols + c0 + 1];
        const h01 = this.heights[(r0 + 1) * this.cols + c0];
        const h11 = this.heights[(r0 + 1) * this.cols + c0 + 1];

        return THREE.MathUtils.lerp(
          THREE.MathUtils.lerp(h00, h10, tx),
          THREE.MathUtils.lerp(h01, h11, tx),
          tz
        );
      }

      /**
       * Stamps a subtle, realistic elongated bootprint into the compacted dirt road
       * (with slight heel & toe impression + tiny displaced dirt rim) and kicks up
       * fine airborne dust puffs & scattered dirt pebbles.
       */
      applyFootstep(worldPoint, headingAngle = 0, isLeftFoot = true) {
        const localPt = this.group.worldToLocal(worldPoint.clone());
        const halfW = this.width * 0.5;
        const halfL = this.length * 0.5;

        if (Math.abs(localPt.x) > halfW || Math.abs(localPt.z) > halfL) {
          return false;
        }

        // Lateral left/right stance offset
        const lateralSign = isLeftFoot ? -1 : 1;
        const footCenter = new THREE.Vector2(
          localPt.x + Math.cos(headingAngle) * 0.11 * lateralSign,
          localPt.z - Math.sin(headingAngle) * 0.11 * lateralSign
        );

        const cosA = Math.cos(headingAngle);
        const sinA = Math.sin(headingAngle);
        const bootHalfLen = 0.21;
        const bootHalfWid = 0.115;
        const searchRadius = 0.34;

        const dx = this.width / this.segX;
        const dz = this.length / this.segZ;
        const cMin = Math.max(0, Math.floor((footCenter.x - searchRadius + halfW) / dx));
        const cMax = Math.min(this.segX, Math.ceil((footCenter.x + searchRadius + halfW) / dx));
        const rMin = Math.max(0, Math.floor((footCenter.y - searchRadius + halfL) / dz));
        const rMax = Math.min(this.segZ, Math.ceil((footCenter.y + searchRadius + halfL) / dz));

        let modified = false;
        const subtleIndent = 0.017; // Minor realistic dirt compression

        for (let r = rMin; r <= rMax; r++) {
          const vz = -halfL + r * dz;
          for (let c = cMin; c <= cMax; c++) {
            const vx = -halfW + c * dx;
            const relX = vx - footCenter.x;
            const relZ = vz - footCenter.y;

            // Rotate into boot-aligned local space
            const u = (relX * cosA - relZ * sinA) / bootHalfWid;
            const v = (relX * sinA + relZ * cosA) / bootHalfLen;
            const ellipDist = Math.hypot(u, v);

            const idx = r * this.cols + c;
            if (ellipDist < 1.0) {
              // Subtle heel/forefoot arch modulation
              const arch = 0.85 + 0.15 * Math.cos(v * Math.PI * 1.4);
              const press = (1.0 - ellipDist * ellipDist) * subtleIndent * arch;
              // Limit cumulative compression so packed dirt never becomes a deep crater
              const targetH = Math.max(this.restHeights[idx] - 0.028, this.heights[idx] - press);
              this.heights[idx] = targetH;
              this.footprintDepth[idx] = Math.min(1.0, this.footprintDepth[idx] + (1.0 - ellipDist) * 0.72);
              modified = true;
            } else if (ellipDist < 1.45) {
              // Tiny displaced dirt rim around boot sole
              const rimT = (ellipDist - 1.0) / 0.45;
              const rim = Math.sin(rimT * Math.PI) * subtleIndent * 0.28;
              this.heights[idx] = Math.min(this.restHeights[idx] + 0.014, this.heights[idx] + rim);
              modified = true;
            }
          }
        }

        if (modified) {
          this._spawnDustAndPebbles(footCenter);
          this.syncGeometry();
        }
        return modified;
      }

      _spawnDustAndPebbles(localXZ) {
        const baseY = this.sampleHeightAtLocal(localXZ.x, localXZ.y) + 0.015;

        // 1. Low-poly airborne dirt dust puffs
        for (let i = 0; i < 4; i++) {
          if (this.dustParticles.length > 90) break;
          const dGeo = new THREE.DodecahedronGeometry(0.045 + Math.random() * 0.035, 0);
          const dMat = new THREE.MeshStandardMaterial({
            color: 0xa88b63,
            roughness: 1.0,
            transparent: true,
            opacity: 0.55,
            flatShading: true
          });
          const m = new THREE.Mesh(dGeo, dMat);
          const ang = Math.random() * Math.PI * 2;
          m.position.set(localXZ.x + Math.cos(ang) * 0.08, baseY, localXZ.y + Math.sin(ang) * 0.08);
          this.fxGroup.add(m);

          this.dustParticles.push({
            mesh: m,
            vel: new THREE.Vector3(Math.cos(ang) * 0.25, 0.22 + Math.random() * 0.24, Math.sin(ang) * 0.25),
            life: 0.95 + Math.random() * 0.35,
            maxLife: 1.15
          });
        }

        // 2. Tiny kicked-up dirt pebbles
        for (let i = 0; i < 3; i++) {
          if (this.pebbleParticles.length > 70) break;
          const pGeo = new THREE.TetrahedronGeometry(0.014 + Math.random() * 0.01, 0);
          const pMat = new THREE.MeshStandardMaterial({
            color: 0x5c442a,
            roughness: 0.9,
            flatShading: true
          });
          const m = new THREE.Mesh(pGeo, pMat);
          const ang = Math.random() * Math.PI * 2;
          m.position.set(localXZ.x, baseY + 0.01, localXZ.y);
          this.fxGroup.add(m);

          const spd = 0.4 + Math.random() * 0.55;
          this.pebbleParticles.push({
            mesh: m,
            vel: new THREE.Vector3(Math.cos(ang) * spd, 0.65 + Math.random() * 0.55, Math.sin(ang) * spd),
            life: 0.85
          });
        }
      }

      resetRoad() {
        for (let i = 0; i < this.vertexCount; i++) {
          this.heights[i] = this.restHeights[i];
          this.footprintDepth[i] = 0.0;
        }
        this.syncGeometry();
      }

      update(dt) {
        // Animate expanding dirt dust puffs
        for (let i = this.dustParticles.length - 1; i >= 0; i--) {
          const d = this.dustParticles[i];
          d.life -= dt;
          d.mesh.position.addScaledVector(d.vel, dt);
          d.vel.multiplyScalar(Math.pow(0.25, dt));
          const progress = 1.0 - Math.max(0, d.life / d.maxLife);
          const scale = 1.0 + progress * 1.65;
          d.mesh.scale.set(scale, scale * 0.75, scale);
          d.mesh.material.opacity = (1.0 - progress) * 0.52;
          d.mesh.rotation.y += 1.5 * dt;

          if (d.life <= 0) {
            this.fxGroup.remove(d.mesh);
            d.mesh.geometry.dispose();
            d.mesh.material.dispose();
            this.dustParticles.splice(i, 1);
          }
        }

        // Animate tiny kicked-up dirt pebbles
        for (let i = this.pebbleParticles.length - 1; i >= 0; i--) {
          const p = this.pebbleParticles[i];
          p.life -= dt;
          p.vel.y -= 8.5 * dt;
          p.mesh.position.addScaledVector(p.vel, dt);
          p.mesh.rotation.x += 9 * dt;
          const surfH = this.sampleHeightAtLocal(p.mesh.position.x, p.mesh.position.z);
          if (p.mesh.position.y <= surfH || p.life <= 0) {
            this.fxGroup.remove(p.mesh);
            p.mesh.geometry.dispose();
            p.mesh.material.dispose();
            this.pebbleParticles.splice(i, 1);
          }
        }
      }
    }
export {ProceduralEnvTextures, CarvedRockSystem, FoliagePropSystem, DirtRoadSystem};
