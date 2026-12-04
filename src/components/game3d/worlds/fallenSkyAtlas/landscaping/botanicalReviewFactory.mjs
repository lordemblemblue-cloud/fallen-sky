/* eslint-disable -- owner-supplied generated asset factory */
// Extracted from the owner's Stage 10 review; no studio renderer or DOM controls.
export function createBotanicalTreeFactory(THREE, document = globalThis.document){
    function mulberry32(seed) {
      let a = seed >>> 0;
      return function () {
        a |= 0;
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }

    function hash2D(ix, iy, seed = 1) {
      let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
      n = (n ^ (n >>> 13)) >>> 0;
      n = Math.imul(n, 1274126177) >>> 0;
      return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
    }

    function valueNoise2D(x, y, seed = 1) {
      const ix = Math.floor(x);
      const iy = Math.floor(y);
      const fx = x - ix;
      const fy = y - iy;
      const ux = fx * fx * (3 - 2 * fx);
      const uy = fy * fy * (3 - 2 * fy);
      const a = hash2D(ix, iy, seed);
      const b = hash2D(ix + 1, iy, seed);
      const c = hash2D(ix, iy + 1, seed);
      const d = hash2D(ix + 1, iy + 1, seed);
      return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
    }

    function fbm2D(x, y, octaves = 4, seed = 1) {
      let val = 0;
      let amp = 0.5;
      let freq = 1.0;
      let norm = 0;
      for (let i = 0; i < octaves; i++) {
        val += amp * valueNoise2D(x * freq, y * freq, seed + i * 31);
        norm += amp;
        amp *= 0.5;
        freq *= 2.02;
      }
      return val / norm;
    }

    // High-Craft 512x512 Procedural PBR Bark Albedo, Normal, Bump & Roughness Maps
    function createBarkPBR({
      baseHex,
      darkHex,
      crackHex,
      mossHex = null,
      sumiMode = false,
      lenticels = false,
      spiralTwist = 0.0,
      crackIntensity = 1.0,
      seed = 10
    }) {
      const size = 256;
      const cCanvas = document.createElement('canvas');
      const bCanvas = document.createElement('canvas');
      const nCanvas = document.createElement('canvas');
      const rCanvas = document.createElement('canvas');
      cCanvas.width = bCanvas.width = nCanvas.width = rCanvas.width = size;
      cCanvas.height = bCanvas.height = nCanvas.height = rCanvas.height = size;

      const cCtx = cCanvas.getContext('2d');
      const bCtx = bCanvas.getContext('2d');
      const nCtx = nCanvas.getContext('2d');
      const rCtx = rCanvas.getContext('2d');

      const cImg = cCtx.createImageData(size, size);
      const bImg = bCtx.createImageData(size, size);
      const nImg = nCtx.createImageData(size, size);
      const rImg = rCtx.createImageData(size, size);
      const heightField = new Float32Array(size * size);

      const cBase = new THREE.Color(baseHex);
      const cDark = new THREE.Color(darkHex);
      const cCrack = new THREE.Color(crackHex);
      const cMoss = mossHex ? new THREE.Color(mossHex) : null;

      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const u = x / size;
          const v = y / size;

          const twistedU = u + v * spiralTwist;
          const macroWarp = fbm2D(twistedU * 6.5, v * 3.8, 3, seed) * 0.42;
          const ridge = Math.abs(Math.sin((twistedU * 20 + macroWarp * 5.6) * Math.PI));
          const subRidge = Math.abs(Math.sin((twistedU * 44 - macroWarp * 4.2) * Math.PI));
          const fineGrain = fbm2D(twistedU * 64, v * 20, 3, seed + 83);
          const plateBreak = fbm2D(twistedU * 14, v * 22, 3, seed + 149);

          const furrow = Math.pow(ridge, 1.35) * 0.56 + Math.pow(subRidge, 1.5) * 0.18 + fineGrain * 0.16 + plateBreak * 0.10;
          const crackMask = furrow < (0.36 * crackIntensity) ? (1 - furrow / (0.36 * crackIntensity)) : 0;

          const col = cBase.clone().lerp(cDark, 1 - furrow);
          if (crackMask > 0) {
            col.lerp(cCrack, Math.min(1, crackMask * 1.35));
          }

          if (furrow > 0.72) {
            col.offsetHSL(0, -0.02, (furrow - 0.72) * 0.22);
          }
          if (cMoss && furrow > 0.55 && fbm2D(u * 18, v * 18, 3, seed + 191) > 0.67) {
            col.lerp(cMoss, 0.42);
          }

          if (lenticels) {
            const band = Math.sin(v * 110 + fbm2D(u * 10, v * 10, 2, seed + 211) * 4.5);
            if (band > 0.84 && fbm2D(u * 24, v * 44, 2, seed + 233) > 0.42) {
              col.lerp(new THREE.Color('#d6aba4'), 0.52);
            }
          }

          if (sumiMode) {
            const inkStroke = fbm2D(u * 22, v * 6.0, 3, seed + 311);
            if (inkStroke < 0.25) col.multiplyScalar(0.46);
            const paperGrain = (fbm2D(u * 96, v * 96, 2, seed + 353) - 0.5) * 0.06;
            col.offsetHSL(0, 0, paperGrain);
          }

          const pIdx = y * size + x;
          const idx = pIdx * 4;
          cImg.data[idx] = Math.min(255, Math.max(0, col.r * 255));
          cImg.data[idx + 1] = Math.min(255, Math.max(0, col.g * 255));
          cImg.data[idx + 2] = Math.min(255, Math.max(0, col.b * 255));
          cImg.data[idx + 3] = 255;

          const hNorm = Math.max(0, Math.min(1, furrow * 0.88 + fineGrain * 0.12 - crackMask * 0.58));
          heightField[pIdx] = hNorm;
          const heightVal = Math.round(hNorm * 255);
          bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = heightVal;
          bImg.data[idx + 3] = 255;

          const roughVal = Math.max(135, Math.min(255, 238 - furrow * 52 + crackMask * 28));
          rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = roughVal;
          rImg.data[idx + 3] = 255;
        }
      }

      // Compute tangent-space normal map from heightField for crisp rounded bark relief
      const strength = 4.2;
      for (let y = 0; y < size; y++) {
        const ym = (y - 1 + size) % size;
        const yp = (y + 1) % size;
        for (let x = 0; x < size; x++) {
          const xm = (x - 1 + size) % size;
          const xp = (x + 1) % size;
          const dX = (heightField[y * size + xp] - heightField[y * size + xm]) * strength;
          const dY = (heightField[yp * size + x] - heightField[ym * size + x]) * strength;
          const invLen = 1.0 / Math.sqrt(dX * dX + dY * dY + 1.0);
          const nx = -dX * invLen;
          const ny = -dY * invLen;
          const nz = invLen;
          const idx = (y * size + x) * 4;
          nImg.data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
          nImg.data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
          nImg.data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
          nImg.data[idx + 3] = 255;
        }
      }

      cCtx.putImageData(cImg, 0, 0);
      bCtx.putImageData(bImg, 0, 0);
      nCtx.putImageData(nImg, 0, 0);
      rCtx.putImageData(rImg, 0, 0);

      const map = new THREE.CanvasTexture(cCanvas);
      const bumpMap = new THREE.CanvasTexture(bCanvas);
      const normalMap = new THREE.CanvasTexture(nCanvas);
      const roughnessMap = new THREE.CanvasTexture(rCanvas);
      [map, bumpMap, normalMap, roughnessMap].forEach((t) => {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(2, 4);
      });
      map.colorSpace = THREE.SRGBColorSpace;
      return { map, bumpMap, normalMap, roughnessMap };
    }

    // Internal Heartwood Concentric Growth Rings & Medullary Rays Texture
    function createHeartwoodTexture({ heartHex, sapHex, ringHex, cracked = false }) {
      const size = 256;
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext('2d');
      const img = ctx.createImageData(size, size);

      const cHeart = new THREE.Color(heartHex);
      const cSap = new THREE.Color(sapHex);
      const cRing = new THREE.Color(ringHex);

      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const dx = (x / size - 0.5) * 2;
          const dy = (y / size - 0.5) * 2;
          const dist = Math.sqrt(dx * dx + dy * dy);
          const angle = Math.atan2(dy, dx);

          const warp = fbm2D(Math.cos(angle) * 2.2 + 3, Math.sin(angle) * 2.2 + 3, 3, 77) * 0.14;
          const r = dist + warp;
          const ringWave = Math.sin(r * 46);
          const isHeart = r < 0.58;

          const col = (isHeart ? cHeart : cSap).clone();
          if (ringWave > 0.55) {
            col.lerp(cRing, 0.58);
          }

          const ray = Math.abs(Math.sin(angle * 19 + fbm2D(r * 6, angle, 2, 19)));
          if (ray > 0.965 && r > 0.12) {
            col.lerp(cRing, 0.45);
          }

          if (cracked) {
            const split = Math.abs(Math.sin(angle * 3 + 0.4));
            if (split > 0.985 && r < 0.85) {
              col.set('#140e0a');
            }
          }

          const idx = (y * size + x) * 4;
          img.data[idx] = Math.min(255, col.r * 255);
          img.data[idx + 1] = Math.min(255, col.g * 255);
          img.data[idx + 2] = Math.min(255, col.b * 255);
          img.data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    }

    // Longitudinal Split Wood Grain Texture for Cracked Snag Interior
    function createLongitudinalWoodGrain({ heartHex, sapHex, splitHex, seed = 42 }) {
      const size = 256;
      const cCanvas = document.createElement('canvas');
      const bCanvas = document.createElement('canvas');
      cCanvas.width = bCanvas.width = size;
      cCanvas.height = bCanvas.height = size;
      const cCtx = cCanvas.getContext('2d');
      const bCtx = bCanvas.getContext('2d');
      const cImg = cCtx.createImageData(size, size);
      const bImg = bCtx.createImageData(size, size);

      const cHeart = new THREE.Color(heartHex);
      const cSap = new THREE.Color(sapHex);
      const cSplit = new THREE.Color(splitHex);

      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const u = x / size;
          const v = y / size;
          const coreDist = Math.abs(u - 0.5) * 2;
          const fiber = Math.sin((u * 42 + fbm2D(u * 10, v * 4, 3, seed) * 2.5) * Math.PI);
          const checkCrack = fbm2D(u * 26, v * 5, 3, seed + 17);

          const col = cHeart.clone().lerp(cSap, Math.pow(coreDist, 1.3));
          if (fiber > 0.3) col.lerp(cSplit, 0.25);
          if (checkCrack < 0.22) col.lerp(cSplit, 0.85);

          const idx = (y * size + x) * 4;
          cImg.data[idx] = Math.min(255, col.r * 255);
          cImg.data[idx + 1] = Math.min(255, col.g * 255);
          cImg.data[idx + 2] = Math.min(255, col.b * 255);
          cImg.data[idx + 3] = 255;

          const h = checkCrack < 0.22 ? 30 : Math.round(145 + fiber * 65);
          bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = h;
          bImg.data[idx + 3] = 255;
        }
      }
      cCtx.putImageData(cImg, 0, 0);
      bCtx.putImageData(bImg, 0, 0);
      const map = new THREE.CanvasTexture(cCanvas);
      const bumpMap = new THREE.CanvasTexture(bCanvas);
      map.colorSpace = THREE.SRGBColorSpace;
      return { map, bumpMap };
    }

    // Individual Leaf, Blossom & Pine Needle Cluster Alpha Textures
    function createFoliageTexture({ primaryHex, secondaryHex, veinHex, style = 'broadleaf' }) {
      const size = 256;
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, size, size);

      if (style === 'broadleaf') {
        const grad = ctx.createLinearGradient(0, size, 0, 18);
        grad.addColorStop(0, secondaryHex);
        grad.addColorStop(0.55, primaryHex);
        grad.addColorStop(1, '#86efac');

        ctx.save();
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(128, 240);
        ctx.bezierCurveTo(44, 195, 36, 98, 128, 18);
        ctx.bezierCurveTo(220, 98, 212, 195, 128, 240);
        ctx.fill();

        // Crisp Sumi-e ink leaf outline & central/lateral veins
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 4.5;
        ctx.stroke();

        ctx.strokeStyle = veinHex;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(128, 244);
        ctx.lineTo(128, 28);
        ctx.stroke();

        ctx.lineWidth = 2.0;
        for (let i = 0; i < 6; i++) {
          const y0 = 205 - i * 28;
          const span = 54 - i * 6;
          ctx.beginPath();
          ctx.moveTo(128, y0);
          ctx.quadraticCurveTo(128 - span * 0.5, y0 - 10, 128 - span, y0 - 24);
          ctx.moveTo(128, y0 - 6);
          ctx.quadraticCurveTo(128 + span * 0.5, y0 - 16, 128 + span, y0 - 30);
          ctx.stroke();
        }
        ctx.restore();
      } else if (style === 'sakura') {
        ctx.save();
        ctx.translate(128, 128);
        for (let p = 0; p < 5; p++) {
          ctx.save();
          ctx.rotate((p * Math.PI * 2) / 5);
          const pGrad = ctx.createRadialGradient(0, -24, 6, 0, -68, 78);
          pGrad.addColorStop(0, '#be185d');
          pGrad.addColorStop(0.32, secondaryHex);
          pGrad.addColorStop(1, primaryHex);
          ctx.fillStyle = pGrad;
          ctx.beginPath();
          ctx.moveTo(0, -10);
          ctx.bezierCurveTo(-36, -34, -44, -95, -8, -110);
          ctx.lineTo(0, -96);
          ctx.lineTo(8, -110);
          ctx.bezierCurveTo(44, -95, 36, -34, 0, -10);
          ctx.fill();
          ctx.strokeStyle = '#1e1b2e';
          ctx.lineWidth = 2.6;
          ctx.stroke();
          ctx.restore();
        }
        // Stamens
        ctx.fillStyle = '#fde047';
        for (let s = 0; s < 10; s++) {
          const a = (s * Math.PI * 2) / 10;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * 16, Math.sin(a) * 16, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      } else if (style === 'desert_leaf') {
        ctx.save();
        ctx.fillStyle = primaryHex;
        ctx.beginPath();
        ctx.moveTo(128, 238);
        ctx.bezierCurveTo(86, 175, 82, 85, 128, 22);
        ctx.bezierCurveTo(174, 85, 170, 175, 128, 238);
        ctx.fill();
        ctx.strokeStyle = veinHex;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(128, 238);
        ctx.lineTo(128, 30);
        ctx.stroke();
        ctx.restore();
      } else if (style === 'pine') {
        ctx.save();
        ctx.translate(128, 235);
        for (let n = -14; n <= 14; n++) {
          const ang = (n / 14) * 1.18;
          const len = 185 - Math.abs(n) * 4.5;
          ctx.strokeStyle = n % 2 === 0 ? primaryHex : secondaryHex;
          ctx.lineWidth = 4.2;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(Math.sin(ang) * len * 0.45, -len * 0.55, Math.sin(ang) * len, -Math.cos(ang) * len);
          ctx.stroke();
        }
        ctx.restore();
      }

      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    }

    // Smooth Rounded Organic Wood Geometry Builder with Bark Furrow Displacement
    function createOrganicWoodGeometry({
      length,
      rBottom,
      rTop,
      radialSegs = 20,
      heightSegs = 18,
      bendX = 0,
      bendZ = 0,
      twist = 0,
      fluteStrength = 0.24,
      seed = 1
    }) {
      const geo = new THREE.CylinderGeometry(rTop, rBottom, length, Math.min(radialSegs, 9), Math.min(heightSegs, 5), false);
      geo.translate(0, length * 0.5, 0);
      const pos = geo.attributes.position;

      for (let i = 0; i < pos.count; i++) {
        let x = pos.getX(i);
        let y = pos.getY(i);
        let z = pos.getZ(i);
        const t = Math.max(0, Math.min(1, y / length));
        const baseAngle = Math.atan2(z, x);
        const angle = baseAngle + t * twist;

        const buttress = t < 0.34 ? Math.pow(1 - t / 0.34, 2.0) * (fluteStrength + 0.24 * Math.sin(angle * 5 + seed)) : 0;
        const barkFurrow = Math.sin(angle * 11 + fbm2D(angle * 2.0 + seed, t * 4.5, 3, seed) * 3.0) * 0.04;
        const microBark = (fbm2D(angle * 3.5 + seed, t * 8.0, 2, seed + 19) - 0.5) * 0.08;
        const scaleR = 1 + buttress + barkFurrow + microBark;

        const origR = Math.sqrt(x * x + z * z) * scaleR;
        x = Math.cos(angle) * origR + Math.pow(t, 1.55) * bendX;
        z = Math.sin(angle) * origR + Math.pow(t, 1.55) * bendZ;

        pos.setXYZ(i, x, y, z);
      }
      geo.computeVertexNormals();
      return geo;
    }

    // Sumi-e Inverted-Hull Charcoal Ink Contour Outline
    const sumiOutlineMat = new THREE.MeshBasicMaterial({
      color: '#09090b',
      side: THREE.BackSide
    });

    function addSumiInkOutline(mesh, thickness = 1.032) {
      const outline = new THREE.Mesh(mesh.geometry, sumiOutlineMat);
      outline.scale.set(thickness, 1.003, thickness);
      mesh.add(outline);
      return outline;
    }

    // Shared Heartwood Materials
    const heartwoodMats = {
      desertDead: new THREE.MeshStandardMaterial({
        map: createHeartwoodTexture({ heartHex: '#6e4e35', sapHex: '#cbb394', ringHex: '#3b2819', cracked: true }),
        roughness: 0.88
      }),
      acacia: new THREE.MeshStandardMaterial({
        map: createHeartwoodTexture({ heartHex: '#7c4a2d', sapHex: '#dec39b', ringHex: '#472816', cracked: true }),
        roughness: 0.84
      }),
      oak: new THREE.MeshStandardMaterial({
        map: createHeartwoodTexture({ heartHex: '#855838', sapHex: '#e6cfa8', ringHex: '#4f321d', cracked: false }),
        roughness: 0.80
      }),
      sakura: new THREE.MeshStandardMaterial({
        map: createHeartwoodTexture({ heartHex: '#9c5a4c', sapHex: '#f2d6c9', ringHex: '#633329', cracked: false }),
        roughness: 0.78
      }),
      pine: new THREE.MeshStandardMaterial({
        map: createHeartwoodTexture({ heartHex: '#a36b43', sapHex: '#f5e2c4', ringHex: '#694023', cracked: false }),
        roughness: 0.82
      })
    };

    // Floating Exposed Root System Builder (Zero Ground/Terrain)
    function buildExposedRootSystem(parentGroup, barkMat, heartMat, {
      trunkRadius = 0.9,
      rootCount = 8,
      rootSpread = 3.8,
      rootDepth = 2.7,
      sumiOutline = false,
      seed = 1
    }) {
      const rng = mulberry32(seed);
      const rootGroup = new THREE.Group();
      parentGroup.add(rootGroup);

      // Central Taproot Core
      const tapGeo = createOrganicWoodGeometry({
        length: rootDepth * 0.88,
        rBottom: trunkRadius * 0.12,
        rTop: trunkRadius * 0.85,
        radialSegs: 16,
        heightSegs: 10,
        bendX: (rng() - 0.5) * 0.3,
        bendZ: (rng() - 0.5) * 0.3,
        fluteStrength: 0.28,
        seed: seed + 3
      });
      tapGeo.translate(0, -rootDepth * 0.82, 0);
      const tapMesh = new THREE.Mesh(tapGeo, barkMat);
      tapMesh.castShadow = true;
      rootGroup.add(tapMesh);
      if (sumiOutline) addSumiInkOutline(tapMesh, 1.028);

      // Radiating Lateral Roots & Sub-Tendrils
      for (let i = 0; i < rootCount; i++) {
        const ang = (i / rootCount) * Math.PI * 2 + (rng() - 0.5) * 0.3;
        const rLen = rootSpread * (0.82 + rng() * 0.45);
        const rGeo = createOrganicWoodGeometry({
          length: rLen,
          rBottom: trunkRadius * 0.44,
          rTop: 0.055,
          radialSegs: 12,
          heightSegs: 10,
          bendX: (rng() - 0.5) * 0.55,
          bendZ: -rootDepth * (0.42 + rng() * 0.25),
          fluteStrength: 0.16,
          seed: seed + i * 17
        });
        const rMesh = new THREE.Mesh(rGeo, barkMat);
        rMesh.rotation.y = ang;
        rMesh.rotation.z = Math.PI * 0.56 + (rng() - 0.5) * 0.16;
        rMesh.position.set(Math.cos(ang) * trunkRadius * 0.48, 0.35, Math.sin(ang) * trunkRadius * 0.48);
        rMesh.castShadow = true;
        rootGroup.add(rMesh);
        if (sumiOutline) addSumiInkOutline(rMesh, 1.035);

        const subLen = rLen * 0.55;
        const subGeo = createOrganicWoodGeometry({
          length: subLen,
          rBottom: trunkRadius * 0.18,
          rTop: 0.025,
          radialSegs: 9,
          heightSegs: 6,
          bendX: 0.2,
          bendZ: -0.35,
          seed: seed + i * 29
        });
        const subMesh = new THREE.Mesh(subGeo, barkMat);
        subMesh.position.set(0, rLen * 0.52, 0);
        subMesh.rotation.set(0.35, (rng() - 0.5) * 0.9, 0.42);
        rMesh.add(subMesh);
        if (sumiOutline) addSumiInkOutline(subMesh, 1.045);
      }

      // Cutaway Root-Collar Cross-Section exposing internal wood rings
      const cutAngle = 0.58;
      const stubGeo = new THREE.CylinderGeometry(trunkRadius * 0.46, trunkRadius * 0.58, 0.68, 18, 1);
      const stubMesh = new THREE.Mesh(stubGeo, barkMat);
      stubMesh.position.set(Math.cos(cutAngle) * trunkRadius * 0.95, -0.18, Math.sin(cutAngle) * trunkRadius * 0.95);
      stubMesh.rotation.set(0.25, -cutAngle, -1.15);
      rootGroup.add(stubMesh);

      const capGeo = new THREE.CircleGeometry(trunkRadius * 0.45, 18);
      capGeo.rotateX(-Math.PI / 2);
      const capMesh = new THREE.Mesh(capGeo, heartMat);
      capMesh.position.y = 0.342;
      stubMesh.add(capMesh);

      return rootGroup;
    }


const trees=[], allBranches=[], interactiveBranchMeshes=[]; const scene=new THREE.Group();
    function buildInteractiveBranch({
      treeData,
      parentObj,
      attachPos,
      attachRot,
      length,
      rBase,
      rTip,
      barkMat,
      heartMat,
      leafMat = null,
      leafCount = 0,
      leafScale = 0.42,
      leafStyle = 'broadleaf',
      sumiOutline = false,
      hasSnow = false,
      isSnowmanStyle = false,
      crackedTip = false,
      strength = 1.0,
      seed = 1
    }) {
      const rng = mulberry32(seed);

      const socketGroup = new THREE.Group();
      socketGroup.position.copy(attachPos);
      socketGroup.rotation.copy(attachRot);
      parentObj.add(socketGroup);

      const pivot = new THREE.Group();
      socketGroup.add(pivot);

      const collarGeo = new THREE.CylinderGeometry(rBase * 1.06, rBase * 1.24, 0.20, 14);
      collarGeo.translate(0, 0.06, 0);
      const collarMesh = new THREE.Mesh(collarGeo, barkMat);
      socketGroup.add(collarMesh);

      const socketHeartGeo = new THREE.CircleGeometry(rBase * 1.03, 16);
      socketHeartGeo.rotateX(-Math.PI / 2);
      const socketHeartMesh = new THREE.Mesh(socketHeartGeo, heartMat);
      socketHeartMesh.position.y = 0.165;
      socketHeartMesh.visible = false;
      socketGroup.add(socketHeartMesh);

      const bendX = (rng() - 0.5) * length * 0.26;
      const bendZ = (rng() - 0.5) * length * 0.26;
      const primaryGeo = createOrganicWoodGeometry({
        length,
        rBottom: rBase,
        rTop: rTip,
        radialSegs: 14,
        heightSegs: 12,
        bendX,
        bendZ,
        twist: (rng() - 0.5) * 0.4,
        fluteStrength: 0.14,
        seed
      });
      const primaryMesh = new THREE.Mesh(primaryGeo, barkMat);
      primaryMesh.castShadow = true;
      pivot.add(primaryMesh);
      if (sumiOutline) addSumiInkOutline(primaryMesh, 1.036);

      if (crackedTip) {
        const tipCap = new THREE.Mesh(new THREE.CircleGeometry(rTip * 0.96, 12), heartMat);
        tipCap.rotation.x = -Math.PI / 2;
        tipCap.position.set(bendX, length, bendZ);
        primaryMesh.add(tipCap);
      }

      // Secondary & Tertiary Sub-Branches
      const twigTips = [];
      const secondaryLimbs = [];
      const secondaryCount = 2;
      for (let s = 0; s < secondaryCount; s++) {
        const frac = 0.44 + s * 0.30;
        const secLen = length * (0.58 - s * 0.08);
        const secRBase = rBase * (0.56 - s * 0.08);
        const secRTip = rTip * 0.72;
        const secBendX = (rng() - 0.5) * secLen * 0.22;
        const secBendZ = (rng() - 0.5) * secLen * 0.22;

        const secGeo = createOrganicWoodGeometry({
          length: secLen,
          rBottom: secRBase,
          rTop: secRTip,
          radialSegs: 11,
          heightSegs: 8,
          bendX: secBendX,
          bendZ: secBendZ,
          seed: seed + s * 13
        });
        const secMesh = new THREE.Mesh(secGeo, barkMat);
        secMesh.position.set(bendX * Math.pow(frac, 1.55), length * frac, bendZ * Math.pow(frac, 1.55));
        const yaw = (s === 0 ? 1 : -1) * (0.65 + rng() * 0.45);
        const pitch = 0.42 + rng() * 0.28;
        secMesh.rotation.set(Math.sin(yaw) * pitch, yaw, Math.cos(yaw) * pitch);
        secMesh.castShadow = true;
        pivot.add(secMesh);
        if (sumiOutline) addSumiInkOutline(secMesh, 1.045);

        if (crackedTip) {
          const secCap = new THREE.Mesh(new THREE.CircleGeometry(secRTip * 0.95, 10), heartMat);
          secCap.rotation.x = -Math.PI / 2;
          secCap.position.set(secBendX, secLen, secBendZ);
          secMesh.add(secCap);
        }

        const tertLen = secLen * 0.52;
        const tertGeo = createOrganicWoodGeometry({
          length: tertLen,
          rBottom: secRBase * 0.48,
          rTop: 0.016,
          radialSegs: 9,
          heightSegs: 6,
          bendX: 0.08,
          bendZ: -0.06,
          seed: seed + s * 31
        });
        const tertMesh = new THREE.Mesh(tertGeo, barkMat);
        tertMesh.position.set(secBendX * 0.65, secLen * 0.65, secBendZ * 0.65);
        tertMesh.rotation.set((rng() - 0.5) * 0.6, (s === 0 ? -0.8 : 0.8), 0.48);
        tertMesh.castShadow = true;
        secMesh.add(tertMesh);
        if (sumiOutline) addSumiInkOutline(tertMesh, 1.05);

        secondaryLimbs.push({
          secMesh,
          secLen,
          secRBase,
          secRTip,
          secBendX,
          secBendZ,
          tertMesh,
          tertLen,
          tertRBase: secRBase * 0.48
        });

        twigTips.push({ parent: pivot, pos: new THREE.Vector3(bendX * frac, length * frac, bendZ * frac), spread: length * 0.28 });
        twigTips.push({ parent: secMesh, pos: new THREE.Vector3(secBendX * 0.55, secLen * 0.55, secBendZ * 0.55), spread: secLen * 0.48 });
        twigTips.push({ parent: secMesh, pos: new THREE.Vector3(secBendX * 0.92, secLen * 0.92, secBendZ * 0.92), spread: secLen * 0.54 });
        twigTips.push({ parent: tertMesh, pos: new THREE.Vector3(0.06, tertLen * 0.82, -0.04), spread: tertLen * 0.62 });
      }

      twigTips.push({ parent: pivot, pos: new THREE.Vector3(bendX * 0.94, length * 0.94, bendZ * 0.94), spread: length * 0.38 });

      // Individual Detailed Foliage Cards (3x denser on Grassland trees)
      if (leafMat && leafCount > 0) {
        const leafGeo = new THREE.PlaneGeometry(leafScale, leafScale * (leafStyle === 'pine' ? 1.25 : 1.15), 1, 1);
        const lPos = leafGeo.attributes.position;
        for (let i = 0; i < lPos.count; i++) {
          const lx = lPos.getX(i);
          const ly = lPos.getY(i);
          lPos.setZ(i, -0.06 * (lx * lx + ly * ly) * 4);
        }
        leafGeo.computeVertexNormals();

        for (let i = 0; i < leafCount; i++) {
          const tip = twigTips[i % twigTips.length];
          const leafMesh = new THREE.Mesh(leafGeo, leafMat); leafMesh.userData.botanicalCard=true;
          const rad = (0.12 + rng() * 0.88) * tip.spread;
          const theta = rng() * Math.PI * 2;
          const phi = (rng() - 0.35) * Math.PI * 0.75;
          leafMesh.position.set(
            tip.pos.x + Math.cos(theta) * Math.cos(phi) * rad,
            tip.pos.y + Math.sin(phi) * rad * 0.68,
            tip.pos.z + Math.sin(theta) * Math.cos(phi) * rad
          );
          leafMesh.rotation.set(
            (rng() - 0.5) * 2.4,
            rng() * Math.PI * 2,
            (rng() - 0.5) * 2.4
          );
          const sMult = 0.72 + rng() * 0.62;
          leafMesh.scale.setScalar(sMult);
          tip.parent.add(leafMesh);
        }
      }

      // Branch-Conforming Snow Mantle (Strictly Winter Trees Only)
      let snowGroup = null;
      const snowPillows = [];
      if (hasSnow) {
        snowGroup = new THREE.Group();
        pivot.add(snowGroup);

        const snowMat = new THREE.MeshStandardMaterial({
          color: '#f8fafc',
          roughness: 0.36,
          metalness: 0.02
        });

        function createBranchSnowSheath({ targetParent, segLen, rBottom, rTop, bX, bZ, padThickness, widthMult, localSeed }) {
          const sheathGeo = new THREE.CylinderGeometry(
            rTop + padThickness * 0.55,
            rBottom + padThickness,
            segLen * 0.94,
            14,
            12,
            false
          );
          sheathGeo.translate(0, segLen * 0.50, 0);
          const sPos = sheathGeo.attributes.position;

          targetParent.updateMatrixWorld(true);
          const invQuat = new THREE.Quaternion();
          targetParent.getWorldQuaternion(invQuat).invert();
          const localUp = new THREE.Vector3(0, 1, 0).applyQuaternion(invQuat).normalize();

          for (let i = 0; i < sPos.count; i++) {
            let sx = sPos.getX(i);
            let sy = sPos.getY(i);
            let sz = sPos.getZ(i);
            const t = Math.max(0, Math.min(1, sy / segLen));

            const rLen = Math.sqrt(sx * sx + sz * sz) || 0.001;
            const dirX = sx / rLen;
            const dirZ = sz / rLen;

            const upDot = dirX * localUp.x + dirZ * localUp.z;
            const pillowNoise = fbm2D(dirX * 2.5 + localSeed, t * 6.0, 3, localSeed);

            if (upDot > -0.15) {
              const topWeight = Math.pow(Math.max(0, (upDot + 0.15) / 1.15), 1.35);
              const swell = 1.0 + topWeight * (0.42 + pillowNoise * 0.35);
              sx = sx * swell * widthMult + localUp.x * padThickness * 0.72 * topWeight;
              sz = sz * swell * widthMult + localUp.z * padThickness * 0.72 * topWeight;
              sy += localUp.y * padThickness * 0.55 * topWeight;
            } else {
              sx *= 0.72;
              sz *= 0.72;
            }

            sx += Math.pow(t, 1.55) * bX;
            sz += Math.pow(t, 1.55) * bZ;
            sPos.setXYZ(i, sx, sy, sz);
          }
          sheathGeo.computeVertexNormals();
          const mesh = new THREE.Mesh(sheathGeo, snowMat);
          mesh.castShadow = true;
          targetParent.add(mesh);
          snowPillows.push({
            mesh,
            localUp,
            basePad: padThickness
          });
        }

        // Primary bough snow mantle
        createBranchSnowSheath({
          targetParent: pivot,
          segLen: length,
          rBottom: rBase,
          rTop: rTip,
          bX: bendX,
          bZ: bendZ,
          padThickness: isSnowmanStyle ? rBase * 1.45 : rBase * 0.62,
          widthMult: isSnowmanStyle ? 1.55 : 1.12,
          localSeed: seed + 61
        });

        // Secondary & tertiary branch snow mantles following every fork
        secondaryLimbs.forEach((sl, idx) => {
          createBranchSnowSheath({
            targetParent: sl.secMesh,
            segLen: sl.secLen,
            rBottom: sl.secRBase,
            rTop: sl.secRTip,
            bX: sl.secBendX,
            bZ: sl.secBendZ,
            padThickness: isSnowmanStyle ? sl.secRBase * 1.55 : sl.secRBase * 0.65,
            widthMult: isSnowmanStyle ? 1.65 : 1.14,
            localSeed: seed + 91 + idx * 17
          });

          createBranchSnowSheath({
            targetParent: sl.tertMesh,
            segLen: sl.tertLen,
            rBottom: sl.tertRBase,
            rTop: 0.02,
            bX: 0.08,
            bZ: -0.06,
            padThickness: isSnowmanStyle ? sl.tertRBase * 1.65 : sl.tertRBase * 0.68,
            widthMult: isSnowmanStyle ? 1.72 : 1.15,
            localSeed: seed + 131 + idx * 23
          });
        });
      }

      const branchRecord = {
        index: allBranches.length,
        treeData,
        pivot,
        socketHeartMesh,
        snowGroup,
        snowPillows,
        heartMat,
        hasSnow,
        rBase,
        length,
        strength,
        baseRotZ: 0,
        snowLoad: hasSnow ? 0.65 : 0,
        broken: false,
        regenTimer: 0,
        regenDuration: 8.5,
        phase: rng() * Math.PI * 2
      };

      pivot.traverse((child) => {
        if (child.isMesh && !snowPillows.some((sp) => sp.mesh === child) && child.material !== sumiOutlineMat) {
          child.userData.branchIndex = branchRecord.index;
          interactiveBranchMeshes.push(child);
        }
      });

      allBranches.push(branchRecord);
      treeData.branches.push(branchRecord);
      return branchRecord;
    }

    function buildDesertDeadSnag(xPos) {
      const group = new THREE.Group();
      group.position.set(xPos, 0, 0);
      scene.add(group);

      const treeData = {
        id: 0,
        name: '1. Split Dead Desert Snag',
        biome: 'DESERT • DEAD SNAG',
        hasSnow: false,
        dims: 'H: 10.6m | W: 10.8m',
        desc: 'Sun-bleached dead desert snag split vertically down the heartwood core, revealing longitudinal wood fibers, concentric growth rings, and jagged limbs. Completely snow-immune.',
        group,
        branches: [],
        focusOffset: new THREE.Vector3(0, 4.8, 16.5)
      };

      const barkTex = createBarkPBR({
        baseHex: '#948676',
        darkHex: '#4f4438',
        crackHex: '#1b1510',
        spiralTwist: 0.35,
        crackIntensity: 1.5,
        seed: 101
      });
      const barkMat = new THREE.MeshStandardMaterial({
        map: barkTex.map,
        normalMap: barkTex.normalMap,
        normalScale: new THREE.Vector2(1.4, 1.4),
        bumpMap: barkTex.bumpMap,
        bumpScale: 0.24,
        roughnessMap: barkTex.roughnessMap,
        roughness: 0.92
      });

      const innerGrainTex = createLongitudinalWoodGrain({
        heartHex: '#6c4d34',
        sapHex: '#cbb191',
        splitHex: '#1a130d',
        seed: 109
      });
      const innerGrainMat = new THREE.MeshStandardMaterial({
        map: innerGrainTex.map,
        bumpMap: innerGrainTex.bumpMap,
        bumpScale: 0.16,
        roughness: 0.85
      });

      const heartMat = heartwoodMats.desertDead;
      buildExposedRootSystem(group, barkMat, heartMat, { trunkRadius: 0.92, rootCount: 9, rootSpread: 4.1, rootDepth: 2.9, seed: 102 });

      const baseTrunkGeo = createOrganicWoodGeometry({
        length: 3.1,
        rBottom: 0.94,
        rTop: 0.78,
        radialSegs: 22,
        heightSegs: 14,
        bendX: 0.18,
        twist: 0.25,
        fluteStrength: 0.30,
        seed: 103
      });
      const baseTrunk = new THREE.Mesh(baseTrunkGeo, barkMat);
      baseTrunk.castShadow = true;
      group.add(baseTrunk);

      // Two fractured split trunk halves revealing longitudinal internal wood
      [-1, 1].forEach((side, idx) => {
        const halfH = idx === 0 ? 5.6 : 4.5;
        const leanX = side * (idx === 0 ? 1.55 : 1.95);
        const leanZ = side * 0.42;

        const halfGeo = new THREE.CylinderGeometry(0.42, 0.72, halfH, 16, 14, false, idx === 0 ? 0 : Math.PI, Math.PI);
        halfGeo.translate(0, halfH * 0.5, 0);
        const pos = halfGeo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const t = Math.max(0, Math.min(1, pos.getY(i) / halfH));
          pos.setX(i, pos.getX(i) + Math.pow(t, 1.45) * leanX);
          pos.setZ(i, pos.getZ(i) + Math.pow(t, 1.45) * leanZ);
        }
        halfGeo.computeVertexNormals();
        const halfMesh = new THREE.Mesh(halfGeo, barkMat);
        halfMesh.position.set(0.18, 2.95, 0);
        halfMesh.castShadow = true;
        group.add(halfMesh);

        // Exposed inner split plank
        const slabGeo = new THREE.PlaneGeometry(1.08, halfH, 4, 14);
        slabGeo.translate(0, halfH * 0.5, 0);
        const sPos = slabGeo.attributes.position;
        for (let i = 0; i < sPos.count; i++) {
          const t = Math.max(0, Math.min(1, sPos.getY(i) / halfH));
          sPos.setX(i, sPos.getX(i) + Math.pow(t, 1.45) * leanX);
          sPos.setZ(i, sPos.getZ(i) + Math.pow(t, 1.45) * leanZ);
        }
        slabGeo.computeVertexNormals();
        const slabMesh = new THREE.Mesh(slabGeo, innerGrainMat);
        slabMesh.material.side = THREE.DoubleSide;
        slabMesh.position.set(0.18, 2.95, 0);
        group.add(slabMesh);

        const cap = new THREE.Mesh(new THREE.CircleGeometry(0.42, 14), heartMat);
        cap.rotation.x = -Math.PI / 2;
        cap.position.set(0.18 + leanX, 2.95 + halfH, leanZ);
        group.add(cap);
      });

      const dryLeafTex = createFoliageTexture({ primaryHex: '#9a7b4f', secondaryHex: '#6e5230', veinHex: '#3d2b16', style: 'desert_leaf' });
      const dryLeafMat = new THREE.MeshStandardMaterial({ map: dryLeafTex, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.85 });

      const snagLimbs = [
        { pos: new THREE.Vector3(-0.75, 5.4, 0.2), rot: new THREE.Euler(0.22, 0.3, 1.05), len: 4.4, r: 0.26, leaves: 4, seed: 111 },
        { pos: new THREE.Vector3(-1.15, 7.2, -0.2), rot: new THREE.Euler(-0.32, -0.2, 0.72), len: 3.8, r: 0.21, leaves: 3, seed: 112 },
        { pos: new THREE.Vector3(1.10, 5.0, -0.25), rot: new THREE.Euler(-0.22, 0.4, -1.08), len: 4.5, r: 0.26, leaves: 3, seed: 113 },
        { pos: new THREE.Vector3(1.65, 6.6, 0.28), rot: new THREE.Euler(0.38, -0.3, -0.68), len: 3.5, r: 0.20, leaves: 2, seed: 114 },
        { pos: new THREE.Vector3(0.15, 4.2, 0.75), rot: new THREE.Euler(0.95, 0.1, 0.18), len: 3.7, r: 0.22, leaves: 0, seed: 115 },
        { pos: new THREE.Vector3(0.20, 4.4, -0.75), rot: new THREE.Euler(-0.92, -0.1, -0.22), len: 3.6, r: 0.21, leaves: 0, seed: 116 }
      ];

      snagLimbs.forEach((cfg) => {
        buildInteractiveBranch({
          treeData,
          parentObj: group,
          attachPos: cfg.pos,
          attachRot: cfg.rot,
          length: cfg.len,
          rBase: cfg.r,
          rTip: 0.06,
          barkMat,
          heartMat,
          leafMat: dryLeafMat,
          leafCount: cfg.leaves,
          leafScale: 0.34,
          leafStyle: 'desert_leaf',
          hasSnow: false,
          crackedTip: true,
          strength: 0.75,
          seed: cfg.seed
        });
      });

      trees.push(treeData);
    }

    // =========================================================================
    // SPECIMEN 2: Barely Alive Scrub Acacia (Sparse Sage Leaves, Zero Snow)
    // =========================================================================
    function buildDesertScrubAcacia(xPos) {
      const group = new THREE.Group();
      group.position.set(xPos, 0, 0);
      scene.add(group);

      const treeData = {
        id: 1,
        name: '2. Barely Alive Scrub Acacia',
        biome: 'DESERT • ARID SCRUB',
        hasSnow: false,
        dims: 'H: 10.2m | W: 11.6m',
        desc: 'Gnarled drought-stressed desert acacia with spiral-fissured bark, an exposed sapwood wound scar, and sparse sage-olive foliage on far-reaching limbs. Zero snow accumulation.',
        group,
        branches: [],
        focusOffset: new THREE.Vector3(0, 4.8, 16.5)
      };
      const barkTex = createBarkPBR({
        baseHex: '#7d6852',
        darkHex: '#423528',
        crackHex: '#1f1811',
        spiralTwist: 0.55,
        crackIntensity: 1.35,
        seed: 201
      });
      const barkMat = new THREE.MeshStandardMaterial({
        map: barkTex.map,
        normalMap: barkTex.normalMap,
        normalScale: new THREE.Vector2(1.35, 1.35),
        bumpMap: barkTex.bumpMap,
        bumpScale: 0.22,
        roughnessMap: barkTex.roughnessMap,
        roughness: 0.90
      });

      const heartMat = heartwoodMats.acacia;
      buildExposedRootSystem(group, barkMat, heartMat, { trunkRadius: 0.84, rootCount: 8, rootSpread: 4.2, rootDepth: 2.8, seed: 202 });

      const trunkGeo = createOrganicWoodGeometry({
        length: 6.4,
        rBottom: 0.86,
        rTop: 0.34,
        radialSegs: 22,
        heightSegs: 20,
        bendX: -0.68,
        bendZ: 0.45,
        twist: 0.75,
        fluteStrength: 0.26,
        seed: 203
      });
      const trunk = new THREE.Mesh(trunkGeo, barkMat);
      trunk.castShadow = true;
      group.add(trunk);

      const scarGeo = new THREE.CylinderGeometry(0.32, 0.46, 2.2, 12, 1, false, -0.45, 0.9);
      const scarMat = new THREE.MeshStandardMaterial({ color: '#c49b6c', roughness: 0.82 });
      const scar = new THREE.Mesh(scarGeo, scarMat);
      scar.position.set(-0.22, 3.1, 0.32);
      scar.rotation.z = 0.14;
      group.add(scar);

      const scrubLeafTex = createFoliageTexture({ primaryHex: '#7c8c58', secondaryHex: '#525e38', veinHex: '#2f381e', style: 'desert_leaf' });
      const scrubLeafMat = new THREE.MeshStandardMaterial({ map: scrubLeafTex, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.78 });

      const acaciaLimbs = [
        { pos: new THREE.Vector3(-0.35, 4.3, 0.24), rot: new THREE.Euler(0.18, 0.2, 1.15), len: 5.2, r: 0.26, leaves: 18, seed: 211 },
        { pos: new THREE.Vector3(-0.42, 4.9, 0.28), rot: new THREE.Euler(-0.22, -0.3, -1.12), len: 5.0, r: 0.25, leaves: 16, seed: 212 },
        { pos: new THREE.Vector3(-0.52, 5.5, 0.34), rot: new THREE.Euler(1.02, 0.4, 0.35), len: 4.5, r: 0.22, leaves: 14, seed: 213 },
        { pos: new THREE.Vector3(-0.56, 5.8, 0.36), rot: new THREE.Euler(-0.98, -0.3, -0.32), len: 4.3, r: 0.21, leaves: 12, seed: 214 },
        { pos: new THREE.Vector3(-0.62, 6.1, 0.40), rot: new THREE.Euler(0.35, 0.7, 0.58), len: 3.9, r: 0.18, leaves: 15, seed: 215 },
        { pos: new THREE.Vector3(-0.66, 6.3, 0.44), rot: new THREE.Euler(-0.32, -0.6, -0.52), len: 3.7, r: 0.17, leaves: 10, seed: 216 }
      ];

      acaciaLimbs.forEach((cfg) => {
        buildInteractiveBranch({
          treeData,
          parentObj: group,
          attachPos: cfg.pos,
          attachRot: cfg.rot,
          length: cfg.len,
          rBase: cfg.r,
          rTip: 0.04,
          barkMat,
          heartMat,
          leafMat: scrubLeafMat,
          leafCount: cfg.leaves,
          leafScale: 0.32,
          leafStyle: 'desert_leaf',
          hasSnow: false,
          strength: 0.92,
          seed: cfg.seed
        });
      });

      trees.push(treeData);
    }

    // =========================================================================
    // SPECIMEN 3: Sumi-e Broadleaf Oak (3x Leaves = 1,720 Leaves, Zero Snow)
    // =========================================================================
    function buildGrasslandSumieOak(xPos) {
      const group = new THREE.Group();
      group.position.set(xPos, 0, 0);
      scene.add(group);

      const treeData = {
        id: 2,
        name: '3. Sumi-e Broadleaf Oak',
        biome: 'GRASSLAND • SUMI-E',
        hasSnow: false,
        dims: 'H: 11.4m | W: 12.4m',
        desc: '1.5x+ monumental oak rendered with Japanese Sumi-e ink-wash brushstrokes, rounded deeply fissured bark, inverted-hull charcoal ink contours, and 1,720 individual veined leaves.',
        group,
        branches: [],
        focusOffset: new THREE.Vector3(0, 5.4, 17.5)
      };

      const barkTex = createBarkPBR({
        baseHex: '#59483b',
        darkHex: '#241c17',
        crackHex: '#0b0908',
        mossHex: '#3c5433',
        sumiMode: true,
        crackIntensity: 1.15,
        seed: 301
      });
      const barkMat = new THREE.MeshStandardMaterial({
        map: barkTex.map,
        normalMap: barkTex.normalMap,
        normalScale: new THREE.Vector2(1.35, 1.35),
        bumpMap: barkTex.bumpMap,
        bumpScale: 0.22,
        roughnessMap: barkTex.roughnessMap,
        roughness: 0.85
      });

      const heartMat = heartwoodMats.oak;
      buildExposedRootSystem(group, barkMat, heartMat, { trunkRadius: 1.02, rootCount: 10, rootSpread: 4.5, rootDepth: 3.1, sumiOutline: true, seed: 302 });

      const trunkGeo = createOrganicWoodGeometry({
        length: 6.8,
        rBottom: 1.05,
        rTop: 0.42,
        radialSegs: 24,
        heightSegs: 20,
        bendX: 0.36,
        bendZ: -0.24,
        twist: 0.22,
        fluteStrength: 0.32,
        seed: 303
      });
      const trunk = new THREE.Mesh(trunkGeo, barkMat);
      trunk.castShadow = true;
      group.add(trunk);
      addSumiInkOutline(trunk, 1.026);

      const leafTex = createFoliageTexture({ primaryHex: '#4da356', secondaryHex: '#1f4f28', veinHex: '#0d1f11', style: 'broadleaf' });
      const leafMat = new THREE.MeshStandardMaterial({
        map: leafTex,
        alphaTest: 0.38,
        side: THREE.DoubleSide,
        roughness: 0.65
      });

      const limbConfigs = [
        { pos: new THREE.Vector3(0.14, 4.4, 0.0), rot: new THREE.Euler(0.18, 0.2, 0.98), len: 5.5, r: 0.34, leaves: 225, seed: 311 },
        { pos: new THREE.Vector3(0.16, 4.7, -0.08), rot: new THREE.Euler(-0.18, -0.2, -0.96), len: 5.4, r: 0.33, leaves: 225, seed: 312 },
        { pos: new THREE.Vector3(0.18, 5.0, 0.12), rot: new THREE.Euler(0.92, 0.3, 0.28), len: 5.1, r: 0.30, leaves: 215, seed: 313 },
        { pos: new THREE.Vector3(0.20, 5.2, -0.14), rot: new THREE.Euler(-0.92, -0.3, -0.28), len: 5.0, r: 0.29, leaves: 215, seed: 314 },
        { pos: new THREE.Vector3(0.24, 5.7, 0.06), rot: new THREE.Euler(0.55, 0.9, 0.72), len: 4.6, r: 0.25, leaves: 210, seed: 315 },
        { pos: new THREE.Vector3(0.26, 5.9, -0.10), rot: new THREE.Euler(-0.55, -0.9, -0.72), len: 4.5, r: 0.24, leaves: 210, seed: 316 },
        { pos: new THREE.Vector3(0.30, 6.3, -0.12), rot: new THREE.Euler(0.45, -0.8, 0.65), len: 4.1, r: 0.22, leaves: 200, seed: 317 },
        { pos: new THREE.Vector3(0.34, 6.6, -0.20), rot: new THREE.Euler(-0.22, 0.4, -0.45), len: 3.8, r: 0.20, leaves: 200, seed: 318 }
      ];

      limbConfigs.forEach((cfg) => {
        buildInteractiveBranch({
          treeData,
          parentObj: group,
          attachPos: cfg.pos,
          attachRot: cfg.rot,
          length: cfg.len,
          rBase: cfg.r,
          rTip: 0.035,
          barkMat,
          heartMat,
          leafMat,
          leafCount: cfg.leaves,
          leafScale: 0.48,
          leafStyle: 'broadleaf',
          sumiOutline: true,
          hasSnow: false,
          strength: 1.18,
          seed: cfg.seed
        });
      });

      trees.push(treeData);
    }

    // =========================================================================
    // SPECIMEN 4: Sumi-e Sakura Cherry Tree (3x Blossoms = 1,620, Zero Snow)
    // =========================================================================
    function buildGrasslandSumieSakura(xPos) {
      const group = new THREE.Group();
      group.position.set(xPos, 0, 0);
      scene.add(group);

      const treeData = {
        id: 3,
        name: '4. Sumi-e Sakura Cherry Tree',
        biome: 'GRASSLAND • SUMI-E',
        hasSnow: false,
        dims: 'H: 10.8m | W: 12.6m',
        desc: 'Sweeping Japanese Sakura cherry tree with rounded lenticel-banded bark, Sumi-e ink outlines, wide arching boughs, 1,620 five-petal blossoms, and drifting petals.',
        group,
        branches: [],
        focusOffset: new THREE.Vector3(0, 5.2, 17.5)
      };

      const barkTex = createBarkPBR({
        baseHex: '#483438',
        darkHex: '#1f1518',
        crackHex: '#0a0708',
        sumiMode: true,
        lenticels: true,
        crackIntensity: 0.90,
        seed: 401
      });
      const barkMat = new THREE.MeshStandardMaterial({
        map: barkTex.map,
        normalMap: barkTex.normalMap,
        normalScale: new THREE.Vector2(1.25, 1.25),
        bumpMap: barkTex.bumpMap,
        bumpScale: 0.18,
        roughnessMap: barkTex.roughnessMap,
        roughness: 0.78
      });

      const heartMat = heartwoodMats.sakura;
      buildExposedRootSystem(group, barkMat, heartMat, { trunkRadius: 0.90, rootCount: 9, rootSpread: 4.3, rootDepth: 2.9, sumiOutline: true, seed: 402 });

      const trunkGeo = createOrganicWoodGeometry({
        length: 6.2,
        rBottom: 0.92,
        rTop: 0.36,
        radialSegs: 22,
        heightSegs: 20,
        bendX: -0.78,
        bendZ: 0.38,
        twist: 0.32,
        fluteStrength: 0.25,
        seed: 403
      });
      const trunk = new THREE.Mesh(trunkGeo, barkMat);
      trunk.castShadow = true;
      group.add(trunk);
      addSumiInkOutline(trunk, 1.026);

      const blossomTex = createFoliageTexture({ primaryHex: '#fbcfe8', secondaryHex: '#f472b6', veinHex: '#831843', style: 'sakura' });
      const blossomMat = new THREE.MeshStandardMaterial({
        map: blossomTex,
        alphaTest: 0.35,
        side: THREE.DoubleSide,
        roughness: 0.55
      });

      const sakuraLimbs = [
        { pos: new THREE.Vector3(-0.34, 4.1, 0.16), rot: new THREE.Euler(0.16, 0.2, 1.12), len: 5.8, r: 0.28, leaves: 245, seed: 411 },
        { pos: new THREE.Vector3(-0.38, 4.4, 0.18), rot: new THREE.Euler(-0.16, -0.2, -1.08), len: 5.5, r: 0.27, leaves: 240, seed: 412 },
        { pos: new THREE.Vector3(-0.48, 4.8, 0.24), rot: new THREE.Euler(0.95, 0.4, 0.32), len: 5.2, r: 0.24, leaves: 230, seed: 413 },
        { pos: new THREE.Vector3(-0.52, 5.0, 0.22), rot: new THREE.Euler(-0.95, -0.3, -0.30), len: 5.0, r: 0.23, leaves: 230, seed: 414 },
        { pos: new THREE.Vector3(-0.62, 5.5, 0.30), rot: new THREE.Euler(0.55, 0.85, 0.75), len: 4.6, r: 0.21, leaves: 225, seed: 415 },
        { pos: new THREE.Vector3(-0.68, 5.8, 0.34), rot: new THREE.Euler(-0.52, -0.85, -0.72), len: 4.5, r: 0.20, leaves: 225, seed: 416 },
        { pos: new THREE.Vector3(-0.74, 6.0, 0.36), rot: new THREE.Euler(0.25, 0.3, 0.45), len: 3.9, r: 0.18, leaves: 225, seed: 417 }
      ];

      sakuraLimbs.forEach((cfg) => {
        buildInteractiveBranch({
          treeData,
          parentObj: group,
          attachPos: cfg.pos,
          attachRot: cfg.rot,
          length: cfg.len,
          rBase: cfg.r,
          rTip: 0.03,
          barkMat,
          heartMat,
          leafMat: blossomMat,
          leafCount: cfg.leaves,
          leafScale: 0.46,
          leafStyle: 'sakura',
          sumiOutline: true,
          hasSnow: false,
          strength: 1.05,
          seed: cfg.seed
        });
      });

      trees.push(treeData);
    }

    // =========================================================================
    // SPECIMEN 5: Snow-Encased "Tree Snowman" (Branch-Conforming Snow Mantles)
    // =========================================================================
    function buildWinterTreeSnowman(xPos) {
      const group = new THREE.Group();
      group.position.set(xPos, 0, 0);
      scene.add(group);

      const treeData = {
        id: 4,
        name: '5. Snow-Encased "Tree Snowman"',
        biome: 'WINTER • HEAVY SNOWPACK',
        hasSnow: true,
        dims: 'H: 11.2m | W: 10.4m',
        desc: 'Tiered alpine conifer heavily buried under sculpted branch-conforming snow mantles that hug every primary, secondary, and tertiary limb while dark pine needles barely peek out.',
        group,
        branches: [],
        focusOffset: new THREE.Vector3(0, 5.4, 17.5)
      };

      const barkTex = createBarkPBR({
        baseHex: '#4f3a2e',
        darkHex: '#241913',
        crackHex: '#120c08',
        seed: 501
      });
      const barkMat = new THREE.MeshStandardMaterial({
        map: barkTex.map,
        normalMap: barkTex.normalMap,
        normalScale: new THREE.Vector2(1.3, 1.3),
        bumpMap: barkTex.bumpMap,
        bumpScale: 0.20,
        roughness: 0.88
      });

      const heartMat = heartwoodMats.pine;
      buildExposedRootSystem(group, barkMat, heartMat, { trunkRadius: 0.88, rootCount: 8, rootSpread: 3.9, rootDepth: 2.8, seed: 502 });

      const trunkGeo = createOrganicWoodGeometry({
        length: 10.6,
        rBottom: 0.88,
        rTop: 0.14,
        radialSegs: 20,
        heightSegs: 22,
        bendX: 0.14,
        fluteStrength: 0.22,
        seed: 503
      });
      const trunk = new THREE.Mesh(trunkGeo, barkMat);
      trunk.castShadow = true;
      group.add(trunk);

      const pineTex = createFoliageTexture({ primaryHex: '#164e36', secondaryHex: '#0f3323', veinHex: '#071c12', style: 'pine' });
      const pineMat = new THREE.MeshStandardMaterial({ map: pineTex, alphaTest: 0.38, side: THREE.DoubleSide, roughness: 0.72 });

      const tiers = [
        { y: 2.6, count: 4, len: 4.8, r: 0.24, pitch: 1.18, needles: 28 },
        { y: 4.5, count: 4, len: 4.1, r: 0.20, pitch: 1.12, needles: 24 },
        { y: 6.4, count: 4, len: 3.3, r: 0.17, pitch: 1.05, needles: 20 },
        { y: 8.2, count: 3, len: 2.4, r: 0.13, pitch: 0.96, needles: 16 }
      ];

      let bSeed = 510;
      tiers.forEach((tier, tIdx) => {
        for (let i = 0; i < tier.count; i++) {
          const yaw = (i / tier.count) * Math.PI * 2 + tIdx * 0.55;
          buildInteractiveBranch({
            treeData,
            parentObj: group,
            attachPos: new THREE.Vector3(0.05, tier.y, 0),
            attachRot: new THREE.Euler(Math.sin(yaw) * tier.pitch, yaw, Math.cos(yaw) * tier.pitch),
            length: tier.len,
            rBase: tier.r,
            rTip: 0.03,
            barkMat,
            heartMat,
            leafMat: pineMat,
            leafCount: tier.needles,
            leafScale: 0.52,
            leafStyle: 'pine',
            hasSnow: true,
            isSnowmanStyle: true,
            strength: 0.85,
            seed: bSeed++
          });
        }
      });

      const snowCapMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.36 });
      const crownSnow = new THREE.Mesh(new THREE.SphereGeometry(1.12, 16, 12), snowCapMat);
      crownSnow.position.set(0.12, 10.6, 0);
      crownSnow.scale.set(1.1, 1.35, 1.1);
      crownSnow.castShadow = true;
      group.add(crownSnow);

      trees.push(treeData);
    }

    // =========================================================================
    // SPECIMEN 6: Snow-Dusted Alpine Pine (Crisp Needles + Upper Snow Caps)
    // =========================================================================
    function buildWinterDustedPine(xPos) {
      const group = new THREE.Group();
      group.position.set(xPos, 0, 0);
      scene.add(group);

      const treeData = {
        id: 5,
        name: '6. Snow-Dusted Alpine Pine',
        biome: 'WINTER • ALPINE CONIFER',
        hasSnow: true,
        dims: 'H: 11.8m | W: 11.2m',
        desc: 'Architectural mountain pine with crisp evergreen needle fans clearly visible beneath branch-hugging upper snow caps. Responds dynamically to snow weight and touch.',
        group,
        branches: [],
        focusOffset: new THREE.Vector3(0, 5.6, 18.0)
      };

      const barkTex = createBarkPBR({
        baseHex: '#5c4132',
        darkHex: '#2b1c14',
        crackHex: '#140c08',
        seed: 601
      });
      const barkMat = new THREE.MeshStandardMaterial({
        map: barkTex.map,
        normalMap: barkTex.normalMap,
        normalScale: new THREE.Vector2(1.3, 1.3),
        bumpMap: barkTex.bumpMap,
        bumpScale: 0.20,
        roughness: 0.86
      });

      const heartMat = heartwoodMats.pine;
      buildExposedRootSystem(group, barkMat, heartMat, { trunkRadius: 0.90, rootCount: 9, rootSpread: 4.1, rootDepth: 2.9, seed: 602 });

      const trunkGeo = createOrganicWoodGeometry({
        length: 11.4,
        rBottom: 0.90,
        rTop: 0.12,
        radialSegs: 20,
        heightSegs: 22,
        bendX: -0.18,
        fluteStrength: 0.24,
        seed: 603
      });
      const trunk = new THREE.Mesh(trunkGeo, barkMat);
      trunk.castShadow = true;
      group.add(trunk);

      const pineTex = createFoliageTexture({ primaryHex: '#22754f', secondaryHex: '#14532d', veinHex: '#092e18', style: 'pine' });
      const pineMat = new THREE.MeshStandardMaterial({ map: pineTex, alphaTest: 0.36, side: THREE.DoubleSide, roughness: 0.65 });

      const tiers = [
        { y: 2.8, count: 4, len: 5.2, r: 0.23, pitch: 1.15, needles: 96 },
        { y: 4.8, count: 4, len: 4.4, r: 0.19, pitch: 1.08, needles: 84 },
        { y: 6.8, count: 4, len: 3.5, r: 0.16, pitch: 1.00, needles: 72 },
        { y: 8.7, count: 3, len: 2.5, r: 0.12, pitch: 0.90, needles: 56 }
      ];

      let bSeed = 610;
      tiers.forEach((tier, tIdx) => {
        for (let i = 0; i < tier.count; i++) {
          const yaw = (i / tier.count) * Math.PI * 2 + tIdx * 0.62;
          buildInteractiveBranch({
            treeData,
            parentObj: group,
            attachPos: new THREE.Vector3(-0.06, tier.y, 0),
            attachRot: new THREE.Euler(Math.sin(yaw) * tier.pitch, yaw, Math.cos(yaw) * tier.pitch),
            length: tier.len,
            rBase: tier.r,
            rTip: 0.028,
            barkMat,
            heartMat,
            leafMat: pineMat,
            leafCount: tier.needles,
            leafScale: 0.56,
            leafStyle: 'pine',
            hasSnow: true,
            isSnowmanStyle: false,
            strength: 1.0,
            seed: bSeed++
          });
        }
      });

      trees.push(treeData);
    }


 [buildDesertDeadSnag,buildDesertScrubAcacia,buildGrasslandSumieOak,buildGrasslandSumieSakura,buildWinterTreeSnowman,buildWinterDustedPine].forEach(fn=>fn(0)); return {trees,sumiOutlineMat};
}
