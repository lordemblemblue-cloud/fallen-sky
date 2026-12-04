// Owner-supplied sacred_lunar_sanctum_3d_webgpu_viewer.html, 2026-12-03.
// Latest dragon-free visual source. MAP03 only. The story owns actual combat.
// Use existing renderer/lighting, no viewer controls, loose rubble or star backdrop.
export const MOON_SANCTUM_SITE = Object.freeze({ x: -75, z: -330, radius: 34 });
export function buildOwnerMoonSanctum(THREE, parent, site) {
  if (!site || !Number.isFinite(site.y) || site.x !== MOON_SANCTUM_SITE.x || site.z !== MOON_SANCTUM_SITE.z) throw new Error('MAP03 sanctum requires surveyed elevation and original site');
  const scene = new THREE.Group();
  scene.name = 'Sacred Lunar Sanctum';
  scene.position.set(site.x, site.y, site.z);
  parent.add(scene);
  const cameraRoot = new THREE.Group();
  cameraRoot.name = 'Moon Sanctum Camera Blockers';
  scene.add(cameraRoot);
    function hash3(x, y, z) {
      const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453123;
      return h - Math.floor(h);
    }

    function valueNoise3D(x, y, z) {
      const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
      const fx = x - ix, fy = y - iy, fz = z - iz;
      const ux = fx * fx * (3 - 2 * fx);
      const uy = fy * fy * (3 - 2 * fy);
      const uz = fz * fz * (3 - 2 * fz);

      const n000 = hash3(ix, iy, iz);
      const n100 = hash3(ix + 1, iy, iz);
      const n010 = hash3(ix, iy + 1, iz);
      const n110 = hash3(ix + 1, iy + 1, iz);
      const n001 = hash3(ix, iy, iz + 1);
      const n101 = hash3(ix + 1, iy, iz + 1);
      const n011 = hash3(ix, iy + 1, iz + 1);
      const n111 = hash3(ix + 1, iy + 1, iz + 1);

      const nx00 = n000 + (n100 - n000) * ux;
      const nx10 = n010 + (n110 - n010) * ux;
      const nx01 = n001 + (n101 - n001) * ux;
      const nx11 = n011 + (n111 - n011) * ux;

      const nxy0 = nx00 + (nx10 - nx00) * uy;
      const nxy1 = nx01 + (nx11 - nx01) * uy;

      return nxy0 + (nxy1 - nxy0) * uz;
    }

    function fbm3(x, y, z, octaves = 4) {
      let val = 0;
      let amp = 0.5;
      let freq = 1.0;
      for (let i = 0; i < octaves; i++) {
        val += amp * (valueNoise3D(x * freq, y * freq, z * freq) * 2.0 - 1.0);
        freq *= 2.07;
        amp *= 0.49;
      }
      return val;
    }

    // 5-octave ridged multifractal tectonic crests (zero golf-ball dimples)
    function ridgedMultifractal3(x, y, z, octaves = 5) {
      let sum = 0;
      let amp = 0.52;
      let freq = 1.0;
      let prev = 1.0;
      for (let i = 0; i < octaves; i++) {
        const n = valueNoise3D(x * freq, y * freq, z * freq) * 2.0 - 1.0;
        let ridge = 1.0 - Math.abs(n);
        ridge = ridge * ridge;
        sum += ridge * amp * prev;
        prev = THREE.MathUtils.clamp(ridge * 1.4, 0.25, 1.0);
        freq *= 2.12;
        amp *= 0.5;
      }
      return sum;
    }

    function getSeamOffsets(x, y, z) {
      const seamX = Math.sin(y * 0.58 + z * 0.42) * 0.24 + Math.cos(z * 1.1) * 0.07;
      const seamY = Math.cos(x * 0.58 - z * 0.42) * 0.24 + Math.sin(z * 1.1) * 0.07;
      return { seamX, seamY };
    }

    const MOON_RADIUS = 5.2;

    function sampleCelestialLunarBiome(nx, ny, nz) {
      const mariaContinent = fbm3(nx * 1.35 + 3.1, ny * 1.35 - 1.7, nz * 1.35 + 2.4, 3);
      const highlandMask = THREE.MathUtils.smoothstep(mariaContinent, -0.18, 0.28);

      // Calm front shrine basin (+Z) framing the blade-sculpted Spiritual Girl relief
      const frontDot = Math.max(0, nz);
      const shrineCalm = Math.pow(frontDot, 3.5) * THREE.MathUtils.smoothstep(1.0 - Math.hypot(nx * 0.9, ny * 0.72), 0.15, 0.75);

      const ridgeRaw = ridgedMultifractal3(nx * 2.35 + 5.2, ny * 2.35 + 1.4, nz * 2.35 - 3.8, 5);
      const fineRidge = ridgedMultifractal3(nx * 5.6 - 2.1, ny * 5.6 + 4.3, nz * 5.6 + 1.2, 3);

      const terraceSteps = Math.floor(ridgeRaw * 6.5) / 6.5;
      const terracedHighland = THREE.MathUtils.lerp(ridgeRaw, terraceSteps, 0.45) * 0.62 + fineRidge * 0.14;
      const mariaRipple = fbm3(nx * 4.2, ny * 4.2, nz * 4.2, 2) * 0.045 - 0.16;

      let height = THREE.MathUtils.lerp(mariaRipple, terracedHighland, highlandMask);
      height = THREE.MathUtils.lerp(height, height * 0.35 + 0.06, shrineCalm * 0.78);

      const sx = nx * MOON_RADIUS;
      const sy = ny * MOON_RADIUS;
      const sz = nz * MOON_RADIUS;
      const { seamX, seamY } = getSeamOffsets(sx, sy, sz);
      const distSeam = Math.min(Math.abs(sx - seamX), Math.abs(sy - seamY));
      const canyonFactor = 1.0 - THREE.MathUtils.smoothstep(distSeam, 0.08, 0.72);
      height -= canyonFactor * 0.24;

      // Glowing mineral fault veins & carved meridian rune channels
      const faultWave = Math.abs(fbm3(nx * 3.8 + 8.1, ny * 3.8 - 4.2, nz * 3.8 + 1.9, 3));
      const mineralVein = (1.0 - THREE.MathUtils.smoothstep(faultWave, 0.0, 0.055)) * (0.4 + 0.6 * highlandMask);
      const seamVein = 1.0 - THREE.MathUtils.smoothstep(distSeam, 0.05, 0.38);
      const totalVein = Math.min(1.0, Math.max(mineralVein, seamVein * 0.85));

      const latRing = Math.abs(Math.abs(ny) - 0.52);
      const eqRing = Math.abs(ny + 0.72);
      const runeChannel = (latRing < 0.016 || eqRing < 0.014) && shrineCalm < 0.35 ? 1.0 : 0.0;
      if (runeChannel > 0.5) {
        height -= 0.075;
      }

      return {
        height,
        highlandMask,
        ridgeRaw,
        canyonFactor,
        totalVein: Math.max(totalVein, runeChannel * 0.95),
        runeChannel
      };
    }

    // Custom Diamond-Section Tapered Blade Geometry (No Cylinders or Round Tubes on Moon Motif)
    function createSculptedBladeGeometry(controlPoints, widthStart, widthEnd, thicknessStart, thicknessEnd, segments = 20, twistTotal = 0) {
      const curve = new THREE.CatmullRomCurve3(controlPoints);
      const frames = curve.computeFrenetFrames(segments, false);
      const pts = curve.getSpacedPoints(segments);

      const ringVerts = [];
      for (let i = 0; i <= segments; i++) {
        const u = i / segments;
        const tipTaper = Math.sin(Math.pow(u, 0.72) * Math.PI * 0.96 + 0.12);
        const w = THREE.MathUtils.lerp(widthStart, widthEnd, u) * (u > 0.78 ? (1.0 - u) / 0.22 : Math.max(0.25, tipTaper));
        const th = THREE.MathUtils.lerp(thicknessStart, thicknessEnd, u) * (u > 0.82 ? (1.0 - u) / 0.18 : 1.0);

        const N = frames.normals[i].clone();
        const B = frames.binormals[i].clone();
        const T = frames.tangents[i];

        if (twistTotal !== 0) {
          const angle = u * twistTotal;
          N.applyAxisAngle(T, angle);
          B.applyAxisAngle(T, angle);
        }

        const p = pts[i];
        const vLeft  = p.clone().addScaledVector(B, -w);
        const vTop   = p.clone().addScaledVector(N, th);
        const vRight = p.clone().addScaledVector(B, w);
        const vBack  = p.clone().addScaledVector(N, -th * 0.55);

        ringVerts.push([vLeft, vTop, vRight, vBack]);
      }

      const positions = [];
      for (let i = 0; i < segments; i++) {
        const r0 = ringVerts[i];
        const r1 = ringVerts[i + 1];
        for (let k = 0; k < 4; k++) {
          const kNext = (k + 1) % 4;
          const a = r0[k], b = r0[kNext], c = r1[kNext], d = r1[k];
          positions.push(
            a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z,
            a.x, a.y, a.z, c.x, c.y, c.z, d.x, d.y, d.z
          );
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.computeVertexNormals();
      return geo;
    }

    // Faceted Crystal Prism Geometry for Geode Walls, Halos & Wisps
    function createQuartzCrystalGeometry(radius = 0.22, length = 1.15, sides = 6) {
      const positions = [];
      const baseH = length * 0.68;
      const tipY = length;

      const ringBottom = [];
      const ringShoulder = [];
      for (let i = 0; i < sides; i++) {
        const a = (i / sides) * Math.PI * 2;
        const rJitter = 1.0 + (hash3(i, sides, length) - 0.5) * 0.18;
        ringBottom.push(new THREE.Vector3(Math.cos(a) * radius * 0.85 * rJitter, 0, Math.sin(a) * radius * 0.85 * rJitter));
        ringShoulder.push(new THREE.Vector3(Math.cos(a) * radius * rJitter, baseH, Math.sin(a) * radius * rJitter));
      }
      const tip = new THREE.Vector3(0, tipY, 0);

      for (let i = 0; i < sides; i++) {
        const next = (i + 1) % sides;
        const b0 = ringBottom[i], b1 = ringBottom[next];
        const s0 = ringShoulder[i], s1 = ringShoulder[next];
        positions.push(
          b0.x, b0.y, b0.z, b1.x, b1.y, b1.z, s1.x, s1.y, s1.z,
          b0.x, b0.y, b0.z, s1.x, s1.y, s1.z, s0.x, s0.y, s0.z,
          s0.x, s0.y, s0.z, s1.x, s1.y, s1.z, tip.x, tip.y, tip.z
        );
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.computeVertexNormals();
      return geo;
    }

    const toggleableMaterials = [];
    function registerMat(mat) {
      toggleableMaterials.push(mat);
      return mat;
    }
    // Pulsing Sacred Core Light inside the 4-piece moon at (0, 14.5, 0)
    const moonCoreLight = new THREE.PointLight(0x38bdf8, 72, 65, 1.35);
    moonCoreLight.position.set(0, 14.5, 0);
    scene.add(moonCoreLight);

    // Astral Lotus Light illuminating the Spiritual Girl's bowed face
    const lotusFaceLight = new THREE.PointLight(0xa5f3fc, 22, 16, 1.4);
    lotusFaceLight.position.set(0, 14.6, 6.6);
    scene.add(lotusFaceLight);

    // Aura Light pooling across the stone tiles directly under the hovering fragment (-17.5, 5.6, 10.5)
    const FRAGMENT_BASE_POS = new THREE.Vector3(-17.5, 5.6, 10.5);
    const fragLight = new THREE.PointLight(0x22d3ee, 38, 28, 1.4);
    fragLight.position.set(-17.5, 3.0, 10.5);
    scene.add(fragLight);
    const matMoonCrust = registerMat(new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.68,
      metalness: 0.18,
      flatShading: true
    }));

    const matFractureWall = registerMat(new THREE.MeshStandardMaterial({
      vertexColors: true,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.48,
      roughness: 0.38,
      metalness: 0.32,
      flatShading: true,
      side: THREE.DoubleSide
    }));

    const matGeodeCrystal = registerMat(new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      emissive: 0x0284c7,
      emissiveIntensity: 1.85,
      roughness: 0.12,
      metalness: 0.15,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.92,
      flatShading: true
    }));

    const matSacredCore = registerMat(new THREE.MeshPhysicalMaterial({
      color: 0xf0f9ff,
      emissive: 0x38bdf8,
      emissiveIntensity: 2.5,
      roughness: 0.1,
      metalness: 0.2,
      clearcoat: 1.0,
      flatShading: true
    }));

    const matSacredHalo = registerMat(new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.55,
      roughness: 0.22,
      metalness: 0.65,
      flatShading: true
    }));

    const matSacredHaloSecondary = registerMat(new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.15,
      roughness: 0.3,
      metalness: 0.5,
      flatShading: true
    }));

    const matMaidenAlabaster = registerMat(new THREE.MeshPhysicalMaterial({
      color: 0xf1f5f9,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.28,
      roughness: 0.32,
      metalness: 0.08,
      clearcoat: 0.65,
      flatShading: true
    }));

    const matMaidenSilk = registerMat(new THREE.MeshPhysicalMaterial({
      color: 0xe2e8f0,
      emissive: 0x22d3ee,
      emissiveIntensity: 0.52,
      roughness: 0.26,
      metalness: 0.18,
      clearcoat: 0.8,
      flatShading: true
    }));

    const matHagoromoAura = registerMat(new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.45,
      roughness: 0.18,
      metalness: 0.1,
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
      flatShading: true
    }));

    const matStoneDark = registerMat(new THREE.MeshStandardMaterial({
      color: 0x2a3342,
      roughness: 0.88,
      metalness: 0.08,
      flatShading: true
    }));

    const matStonePillar = registerMat(new THREE.MeshStandardMaterial({
      color: 0x7c8798,
      roughness: 0.78,
      metalness: 0.08,
      flatShading: true
    }));

    const matStoneRuin = registerMat(new THREE.MeshStandardMaterial({
      color: 0x525d6e,
      roughness: 0.86,
      metalness: 0.06,
      flatShading: true
    }));

    const matTileBase = registerMat(new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.82,
      metalness: 0.1,
      flatShading: true
    }));

    // =========================================================================
    // 4. CENTERPIECE: 4-PIECE SPIRITUAL MOON GEODE AT (0, 14.5, 0)
    // =========================================================================
    const moonSystemGroup = new THREE.Group();
    moonSystemGroup.position.set(0, 14.5, 0);
    scene.add(moonSystemGroup);

    const moonBodyGroup = new THREE.Group();
    moonSystemGroup.add(moonBodyGroup);

    const dynamicVeinColorRefs = [];
    function registerDynamicVertexColors(geometry, veinWeights, baseColorsRGB) {
      dynamicVeinColorRefs.push({ geometry, veinWeights, baseColorsRGB });
    }

    const COL_MARIA_DEEP    = new THREE.Color(0x131c2e);
    const COL_MARIA_SLATE   = new THREE.Color(0x1e293b);
    const COL_HIGHLAND_MID  = new THREE.Color(0x94a3b8);
    const COL_HIGHLAND_PEAK = new THREE.Color(0xf1f5f9);
    const COL_CREVICE       = new THREE.Color(0x0f172a);
    const COL_VEIN_DEFAULT  = new THREE.Color(0x67e8f9);

    function computeLunarVertexColor(biome, outBaseColor) {
      const mariaCol = COL_MARIA_DEEP.clone().lerp(COL_MARIA_SLATE, THREE.MathUtils.clamp(biome.ridgeRaw * 1.2, 0, 1));
      const highCol = COL_HIGHLAND_MID.clone().lerp(COL_HIGHLAND_PEAK, THREE.MathUtils.clamp((biome.ridgeRaw - 0.35) * 1.65, 0, 1));
      outBaseColor.copy(mariaCol).lerp(highCol, biome.highlandMask);
      if (biome.canyonFactor > 0.01) {
        outBaseColor.lerp(COL_CREVICE, biome.canyonFactor * 0.65);
      }
      return biome.totalVein;
    }

    function createVolumetricMoonQuadrants() {
      const baseGeo = new THREE.IcosahedronGeometry(MOON_RADIUS, 5);
      const nonIndexed = baseGeo.toNonIndexed();
      const pos = nonIndexed.attributes.position;

      const outerPos = [[], [], [], []];
      const outerBaseRGB = [[], [], [], []];
      const outerVeinW = [[], [], [], []];

      const wallPos = [[], [], [], []];
      const wallBaseRGB = [[], [], [], []];
      const wallVeinW = [[], [], [], []];

      const crystalSeeds = [[], [], [], []];

      const vA = new THREE.Vector3();
      const vB = new THREE.Vector3();
      const vC = new THREE.Vector3();
      const centroid = new THREE.Vector3();
      const tempCol = new THREE.Color();

      // Inset inner geode cavity shell at 0.78 scale
      const INNER_CAVITY_SCALE = 0.78;

      function displaceAndColor(v) {
        const dir = v.clone().normalize();
        const biome = sampleCelestialLunarBiome(dir.x, dir.y, dir.z);
        const r = MOON_RADIUS + biome.height;
        const p = dir.clone().multiplyScalar(r);
        const veinW = computeLunarVertexColor(biome, tempCol);
        return { p, dir, r, rgb: [tempCol.r, tempCol.g, tempCol.b], veinW };
      }

      function getQuadrantIndex(pt) {
        const { seamX, seamY } = getSeamOffsets(pt.x, pt.y, pt.z);
        const qx = pt.x >= seamX ? 1 : -1;
        const qy = pt.y >= seamY ? 1 : -1;
        if (qx > 0 && qy > 0) return 0;
        if (qx < 0 && qy > 0) return 1;
        if (qx < 0 && qy < 0) return 2;
        return 3;
      }

      const triCount = pos.count / 3;
      const triQuad = new Int8Array(triCount);

      for (let t = 0; t < triCount; t++) {
        const i = t * 3;
        vA.fromBufferAttribute(pos, i);
        vB.fromBufferAttribute(pos, i + 1);
        vC.fromBufferAttribute(pos, i + 2);
        centroid.copy(vA).add(vB).add(vC).divideScalar(3);
        triQuad[t] = getQuadrantIndex(centroid);
      }

      const edgeMaps = [new Map(), new Map(), new Map(), new Map()];
      function vertKey(v) {
        return `${Math.round(v.x * 1000)},${Math.round(v.y * 1000)},${Math.round(v.z * 1000)}`;
      }

      for (let t = 0; t < triCount; t++) {
        const q = triQuad[t];
        const i = t * 3;
        vA.fromBufferAttribute(pos, i);
        vB.fromBufferAttribute(pos, i + 1);
        vC.fromBufferAttribute(pos, i + 2);

        const dA = displaceAndColor(vA);
        const dB = displaceAndColor(vB);
        const dC = displaceAndColor(vC);

        outerPos[q].push(dA.p.x, dA.p.y, dA.p.z, dB.p.x, dB.p.y, dB.p.z, dC.p.x, dC.p.y, dC.p.z);
        outerBaseRGB[q].push(...dA.rgb, ...dB.rgb, ...dC.rgb);
        outerVeinW[q].push(dA.veinW, dB.veinW, dC.veinW);

        // Inset inner geode cavity shell (0.78 scale relative to outer crust)
        const iA = dA.p.clone().multiplyScalar(INNER_CAVITY_SCALE);
        const iB = dB.p.clone().multiplyScalar(INNER_CAVITY_SCALE);
        const iC = dC.p.clone().multiplyScalar(INNER_CAVITY_SCALE);
        wallPos[q].push(iA.x, iA.y, iA.z, iC.x, iC.y, iC.z, iB.x, iB.y, iB.z);
        wallBaseRGB[q].push(0.08, 0.14, 0.26, 0.08, 0.14, 0.26, 0.08, 0.14, 0.26);
        wallVeinW[q].push(0.88, 0.88, 0.88);

        const verts = [
          { raw: vA.clone(), disp: dA, inner: iA },
          { raw: vB.clone(), disp: dB, inner: iB },
          { raw: vC.clone(), disp: dC, inner: iC }
        ];
        for (let e = 0; e < 3; e++) {
          const u0 = verts[e];
          const u1 = verts[(e + 1) % 3];
          const k0 = vertKey(u0.raw);
          const k1 = vertKey(u1.raw);
          const revKey = `${k1}|${k0}`;
          if (edgeMaps[q].has(revKey)) {
            edgeMaps[q].delete(revKey);
          } else {
            edgeMaps[q].set(`${k0}|${k1}`, { u0, u1 });
          }
        }
      }

      // Extrude volumetric 3D fracture rock walls connecting outer crust edge to 0.78 inner cavity shell
      for (let q = 0; q < 4; q++) {
        let edgeIdx = 0;
        for (const { u0, u1 } of edgeMaps[q].values()) {
          const o0 = u0.disp.p;
          const o1 = u1.disp.p;
          const in0 = u0.inner;
          const in1 = u1.inner;

          const mid0 = o0.clone().lerp(in0, 0.52);
          const mid1 = o1.clone().lerp(in1, 0.52);
          mid0.y += (hash3(o0.x, o0.y, o0.z) - 0.5) * 0.18;
          mid1.y += (hash3(o1.x, o1.y, o1.z) - 0.5) * 0.18;

          wallPos[q].push(
            o0.x, o0.y, o0.z, mid0.x, mid0.y, mid0.z, mid1.x, mid1.y, mid1.z,
            o0.x, o0.y, o0.z, mid1.x, mid1.y, mid1.z, o1.x, o1.y, o1.z,
            mid0.x, mid0.y, mid0.z, in0.x, in0.y, in0.z, in1.x, in1.y, in1.z,
            mid0.x, mid0.y, mid0.z, in1.x, in1.y, in1.z, mid1.x, mid1.y, mid1.z
          );
          wallBaseRGB[q].push(
            0.12, 0.17, 0.27, 0.10, 0.18, 0.32, 0.10, 0.18, 0.32,
            0.12, 0.17, 0.27, 0.10, 0.18, 0.32, 0.12, 0.17, 0.27,
            0.10, 0.18, 0.32, 0.08, 0.15, 0.28, 0.08, 0.15, 0.28,
            0.10, 0.18, 0.32, 0.08, 0.15, 0.28, 0.10, 0.18, 0.32
          );
          wallVeinW[q].push(0.22, 0.58, 0.58, 0.22, 0.58, 0.22, 0.58, 0.95, 0.95, 0.58, 0.95, 0.58);

          if (edgeIdx % 5 === 0) {
            crystalSeeds[q].push({
              pos: mid0.clone().lerp(o0, 0.32),
              radialDir: u0.disp.dir.clone()
            });
          }
          edgeIdx++;
        }
      }

      const splitDirs = [
        new THREE.Vector3(0.72, 0.68, 0.14).normalize(),
        new THREE.Vector3(-0.72, 0.68, 0.14).normalize(),
        new THREE.Vector3(-0.72, -0.68, -0.14).normalize(),
        new THREE.Vector3(0.72, -0.68, -0.14).normalize()
      ];

      const sharedCrystalGeo = createQuartzCrystalGeometry(0.16, 0.88, 6);
      const quadrants = [];

      for (let q = 0; q < 4; q++) {
        const qGroup = new THREE.Group();

        const oGeo = new THREE.BufferGeometry();
        oGeo.setAttribute('position', new THREE.Float32BufferAttribute(outerPos[q], 3));
        const oColors = new Float32Array(outerBaseRGB[q].length);
        for (let i = 0; i < outerVeinW[q].length; i++) {
          const w = outerVeinW[q][i];
          oColors[i * 3]     = THREE.MathUtils.lerp(outerBaseRGB[q][i * 3], COL_VEIN_DEFAULT.r, w);
          oColors[i * 3 + 1] = THREE.MathUtils.lerp(outerBaseRGB[q][i * 3 + 1], COL_VEIN_DEFAULT.g, w);
          oColors[i * 3 + 2] = THREE.MathUtils.lerp(outerBaseRGB[q][i * 3 + 2], COL_VEIN_DEFAULT.b, w);
        }
        oGeo.setAttribute('color', new THREE.BufferAttribute(oColors, 3));
        oGeo.computeVertexNormals();
        registerDynamicVertexColors(oGeo, outerVeinW[q], outerBaseRGB[q]);

        const oMesh = new THREE.Mesh(oGeo, matMoonCrust);
        oMesh.castShadow = true;
        oMesh.receiveShadow = true;
        qGroup.add(oMesh);

        const wGeo = new THREE.BufferGeometry();
        wGeo.setAttribute('position', new THREE.Float32BufferAttribute(wallPos[q], 3));
        const wColors = new Float32Array(wallBaseRGB[q].length);
        for (let i = 0; i < wallVeinW[q].length; i++) {
          const w = wallVeinW[q][i];
          wColors[i * 3]     = THREE.MathUtils.lerp(wallBaseRGB[q][i * 3], COL_VEIN_DEFAULT.r, w);
          wColors[i * 3 + 1] = THREE.MathUtils.lerp(wallBaseRGB[q][i * 3 + 1], COL_VEIN_DEFAULT.g, w);
          wColors[i * 3 + 2] = THREE.MathUtils.lerp(wallBaseRGB[q][i * 3 + 2], COL_VEIN_DEFAULT.b, w);
        }
        wGeo.setAttribute('color', new THREE.BufferAttribute(wColors, 3));
        wGeo.computeVertexNormals();
        registerDynamicVertexColors(wGeo, wallVeinW[q], wallBaseRGB[q]);

        const wMesh = new THREE.Mesh(wGeo, matFractureWall);
        wMesh.receiveShadow = true;
        qGroup.add(wMesh);

        // Instanced Bioluminescent Crystal Prisms lining interior fracture walls
        const seeds = crystalSeeds[q];
        if (seeds.length > 0) {
          const crystalsPerSeed = 2;
          const instCrystal = new THREE.InstancedMesh(sharedCrystalGeo, matGeodeCrystal, seeds.length * crystalsPerSeed);
          const cDummy = new THREE.Object3D();
          const upVec = new THREE.Vector3(0, 1, 0);
          let idx = 0;
          const seamOutNormal = splitDirs[q].clone().negate().lerp(new THREE.Vector3(0, 0, 1), 0.15).normalize();

          for (let s = 0; s < seeds.length; s++) {
            const seed = seeds[s];
            for (let k = 0; k < crystalsPerSeed; k++) {
              const aim = seed.radialDir.clone().multiplyScalar(0.58)
                .addScaledVector(seamOutNormal, 0.42)
                .add(new THREE.Vector3(
                  (hash3(s, k, 1) - 0.5) * 0.55,
                  (hash3(s, k, 2) - 0.5) * 0.55,
                  (hash3(s, k, 3) - 0.5) * 0.55
                )).normalize();

              cDummy.position.copy(seed.pos).addScaledVector(seamOutNormal, -0.18);
              cDummy.quaternion.setFromUnitVectors(upVec, aim);
              const sc = 0.55 + hash3(s, k, 4) * 0.85;
              cDummy.scale.set(sc * 0.85, sc * (0.8 + hash3(s, k, 5) * 0.7), sc * 0.85);
              cDummy.updateMatrix();
              instCrystal.setMatrixAt(idx++, cDummy.matrix);
            }
          }
          instCrystal.instanceMatrix.needsUpdate = true;
          qGroup.add(instCrystal);
        }

        // Inlaid Celestial Meridian Arc on outer quadrant crust
        const arcCurvePts = [];
        const qSignX = (q === 0 || q === 3) ? 1 : -1;
        const qSignY = (q === 0 || q === 1) ? 1 : -1;
        for (let step = 0; step <= 10; step++) {
          const u = step / 10;
          const theta = (0.14 + u * 0.72) * (Math.PI * 0.5);
          const phi = qSignY * (0.28 + Math.sin(u * Math.PI) * 0.25);
          const dir = new THREE.Vector3(
            qSignX * Math.cos(phi) * Math.sin(theta),
            Math.sin(phi),
            -Math.cos(phi) * Math.cos(theta)
          ).normalize();
          const b = sampleCelestialLunarBiome(dir.x, dir.y, dir.z);
          arcCurvePts.push(dir.multiplyScalar(MOON_RADIUS + b.height + 0.05));
        }
        qGroup.add(new THREE.Mesh(
          createSculptedBladeGeometry(arcCurvePts, 0.055, 0.04, 0.035, 0.025, 14, 0),
          matSacredHaloSecondary
        ));

        // Razor-thin 0.045 default seam gap when 0% United
        qGroup.userData.splitDir = splitDirs[q];
        qGroup.position.copy(splitDirs[q]).multiplyScalar(0.045);

        moonBodyGroup.add(qGroup);
        quadrants.push(qGroup);
      }

      baseGeo.dispose();
      nonIndexed.dispose();
      return quadrants;
    }

    const moonQuadrants = createVolumetricMoonQuadrants();

    // Inner Sacred Core: Counter-Rotating Sacred Merkaba Star + 12-Point Crystalline Lotus Core
    const merkabaCoreGroup = new THREE.Group();
    moonBodyGroup.add(merkabaCoreGroup);

    const tetraUpGeo = new THREE.TetrahedronGeometry(2.05, 0);
    const tetraDownGeo = new THREE.TetrahedronGeometry(2.05, 0);
    tetraDownGeo.rotateX(Math.PI);
    tetraDownGeo.rotateY(Math.PI / 4);

    const merkabaUp = new THREE.Mesh(tetraUpGeo, matSacredCore);
    const merkabaDown = new THREE.Mesh(tetraDownGeo, matGeodeCrystal);
    merkabaCoreGroup.add(merkabaUp, merkabaDown);

    const innerStarLotus = new THREE.Group();
    const corePetalGeo = createQuartzCrystalGeometry(0.28, 1.55, 4);
    for (let i = 0; i < 12; i++) {
      const petal = new THREE.Mesh(corePetalGeo, matSacredCore);
      const phi = Math.acos(1 - 2 * (i + 0.5) / 12);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      const dir = new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta),
        Math.cos(phi),
        Math.sin(phi) * Math.sin(theta)
      ).normalize();
      petal.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      innerStarLotus.add(petal);
    }
    merkabaCoreGroup.add(innerStarLotus);

    // =========================================================================
    // 5. BLADE-SCULPTED SPIRITUAL YOUNG GIRL RELIEF & SPIRITUAL ENERGY SYSTEMS
    // =========================================================================
    const maidenSanctumGroup = new THREE.Group();
    moonBodyGroup.add(maidenSanctumGroup);

    function surfacePointFront(x, y, extraOffset = 0.12) {
      const rSq = Math.max(0.35, MOON_RADIUS * MOON_RADIUS - x * x - y * y);
      const z = Math.sqrt(rSq);
      const dir = new THREE.Vector3(x, y, z).normalize();
      const biome = sampleCelestialLunarBiome(dir.x, dir.y, dir.z);
      return dir.multiplyScalar(MOON_RADIUS + biome.height + extraOffset);
    }

    const headAnchor = surfacePointFront(0.0, 1.62, 0.42);
    const maidenHeadGroup = new THREE.Group();
    maidenHeadGroup.position.copy(headAnchor);
    maidenHeadGroup.rotation.set(0.19, 0.0, 0.04);
    maidenSanctumGroup.add(maidenHeadGroup);

    function createSculptedFaceGeometry() {
      const geo = new THREE.IcosahedronGeometry(0.68, 2);
      const pos = geo.attributes.position;
      const v = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i);
        v.x *= 0.84;
        if (v.y < 0) {
          const chinTaper = 1.0 - Math.min(0.46, Math.abs(v.y) * 0.58);
          v.x *= chinTaper;
          v.z *= 0.88 + chinTaper * 0.1;
          v.y *= 1.08;
        } else {
          v.y *= 0.96;
        }
        if (v.z > 0.2) {
          const cheek = Math.exp(-Math.pow((v.y + 0.08) * 3.5, 2)) * 0.08;
          const eyeSocket = -Math.exp(-Math.pow((v.y - 0.12) * 5.5, 2)) * Math.exp(-Math.pow((Math.abs(v.x) - 0.22) * 5.5, 2)) * 0.09;
          v.z += cheek + eyeSocket;
        }
        pos.setXYZ(i, v.x, v.y, v.z);
      }
      const nonIdx = geo.toNonIndexed();
      nonIdx.computeVertexNormals();
      geo.dispose();
      return nonIdx;
    }

    const faceMesh = new THREE.Mesh(createSculptedFaceGeometry(), matMaidenAlabaster);
    faceMesh.castShadow = true;
    maidenHeadGroup.add(faceMesh);

    const noseMesh = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.28, 4), matMaidenAlabaster);
    noseMesh.position.set(0, -0.02, 0.64);
    noseMesh.rotation.x = Math.PI * 0.42;
    noseMesh.scale.set(0.65, 1.0, 0.85);
    maidenHeadGroup.add(noseMesh);

    for (const side of [-1, 1]) {
      const browPts = [
        new THREE.Vector3(side * 0.09, 0.14, 0.61),
        new THREE.Vector3(side * 0.22, 0.17, 0.58),
        new THREE.Vector3(side * 0.35, 0.12, 0.50)
      ];
      maidenHeadGroup.add(new THREE.Mesh(
        createSculptedBladeGeometry(browPts, 0.025, 0.012, 0.02, 0.01, 6, 0),
        matMaidenSilk
      ));
    }

    // Forehead Tilak Gem, Diadem, Crescent Moon Crown & Sunburst Halo Spikes
    const tilakGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), matSacredCore);
    tilakGem.position.set(0, 0.28, 0.62);
    tilakGem.scale.set(0.65, 1.25, 0.5);
    maidenHeadGroup.add(tilakGem);

    const diademPts = [
      new THREE.Vector3(-0.54, 0.26, 0.32),
      new THREE.Vector3(-0.30, 0.38, 0.55),
      new THREE.Vector3(0.0, 0.44, 0.63),
      new THREE.Vector3(0.30, 0.38, 0.55),
      new THREE.Vector3(0.54, 0.26, 0.32)
    ];
    maidenHeadGroup.add(new THREE.Mesh(
      createSculptedBladeGeometry(diademPts, 0.045, 0.045, 0.035, 0.035, 12, 0),
      matSacredHalo
    ));

    const crescentHornPts = [];
    for (let i = 0; i <= 16; i++) {
      const a = -Math.PI * 0.82 + (i / 16) * (Math.PI * 1.64);
      const r = 1.08;
      crescentHornPts.push(new THREE.Vector3(Math.sin(a) * r, 0.36 + Math.cos(a) * r * 0.88, -0.18));
    }
    maidenHeadGroup.add(new THREE.Mesh(
      createSculptedBladeGeometry(crescentHornPts, 0.02, 0.02, 0.015, 0.015, 22, 0),
      matSacredCore
    ));

    for (let i = 0; i < 9; i++) {
      const ang = -Math.PI * 0.44 + (i / 8) * (Math.PI * 0.88);
      const len = (i % 2 === 0) ? 0.58 : 0.36;
      const ray = new THREE.Mesh(createQuartzCrystalGeometry(0.045, len, 4), matSacredHalo);
      ray.position.set(Math.sin(ang) * 0.96, 0.22 + Math.cos(ang) * 0.96, -0.24);
      ray.rotation.z = -ang;
      maidenHeadGroup.add(ray);
    }

    // Blade-Sculpted Neck, Bodice, Cupped Offering Hands & Pulsing 8-Petal Astral Lotus (Zero Cylinders)
    const neckPts = [
      new THREE.Vector3(0.0, 0.92, headAnchor.z - 0.22),
      new THREE.Vector3(0.0, 1.18, headAnchor.z - 0.18),
      new THREE.Vector3(0.0, 1.42, headAnchor.z - 0.14)
    ];
    maidenSanctumGroup.add(new THREE.Mesh(
      createSculptedBladeGeometry(neckPts, 0.22, 0.17, 0.18, 0.15, 6, 0),
      matMaidenAlabaster
    ));

    const bodiceAnchor = surfacePointFront(0.0, 0.48, 0.28);
    const bodiceGeo = new THREE.OctahedronGeometry(0.76, 1);
    bodiceGeo.scale(0.95, 1.12, 0.52);
    const bodiceMesh = new THREE.Mesh(bodiceGeo, matMaidenAlabaster);
    bodiceMesh.position.copy(bodiceAnchor);
    bodiceMesh.castShadow = true;
    maidenSanctumGroup.add(bodiceMesh);

    for (const side of [-1, 1]) {
      const lapelPts = [
        surfacePointFront(side * 0.48, 0.95, 0.34),
        surfacePointFront(side * 0.22, 0.52, 0.46),
        surfacePointFront(-side * 0.12, 0.12, 0.44)
      ];
      maidenSanctumGroup.add(new THREE.Mesh(
        createSculptedBladeGeometry(lapelPts, 0.14, 0.09, 0.05, 0.04, 8, 0),
        matMaidenSilk
      ));
    }

    const lotusCenterPos = surfacePointFront(0.0, 0.36, 1.28);
    for (const side of [-1, 1]) {
      const armPts = [
        surfacePointFront(side * 0.62, 0.84, 0.32),
        surfacePointFront(side * 0.88, 0.34, 0.58),
        surfacePointFront(side * 0.56, 0.16, 0.98),
        new THREE.Vector3(side * 0.24, lotusCenterPos.y - 0.22, lotusCenterPos.z - 0.12)
      ];
      const armMesh = new THREE.Mesh(
        createSculptedBladeGeometry(armPts, 0.16, 0.09, 0.13, 0.08, 12, side * 0.35),
        matMaidenAlabaster
      );
      armMesh.castShadow = true;
      maidenSanctumGroup.add(armMesh);

      const sleevePts = [
        surfacePointFront(side * 0.76, 0.54, 0.48),
        surfacePointFront(side * 0.96, -0.05, 0.66),
        surfacePointFront(side * 0.72, -0.68, 0.52),
        surfacePointFront(side * 0.85, -1.18, 0.32)
      ];
      const sleeveBlade = new THREE.Mesh(
        createSculptedBladeGeometry(sleevePts, 0.26, 0.05, 0.07, 0.02, 12, side * 0.4),
        matMaidenSilk
      );
      sleeveBlade.castShadow = true;
      maidenSanctumGroup.add(sleeveBlade);

      const palmPts = [
        new THREE.Vector3(side * 0.26, lotusCenterPos.y - 0.24, lotusCenterPos.z - 0.14),
        new THREE.Vector3(side * 0.14, lotusCenterPos.y - 0.28, lotusCenterPos.z + 0.04),
        new THREE.Vector3(side * 0.04, lotusCenterPos.y - 0.22, lotusCenterPos.z + 0.18)
      ];
      maidenSanctumGroup.add(new THREE.Mesh(
        createSculptedBladeGeometry(palmPts, 0.11, 0.06, 0.045, 0.025, 6, -side * 0.5),
        matMaidenAlabaster
      ));
    }

    const astralLotusGroup = new THREE.Group();
    astralLotusGroup.position.copy(lotusCenterPos);
    maidenSanctumGroup.add(astralLotusGroup);

    for (let ring = 0; ring < 2; ring++) {
      const petalCount = 8;
      const tilt = ring === 0 ? 0.98 : 0.48;
      const len = ring === 0 ? 0.52 : 0.38;
      const wid = ring === 0 ? 0.16 : 0.12;
      for (let i = 0; i < petalCount; i++) {
        const a = (i / petalCount) * Math.PI * 2 + (ring * Math.PI / 8);
        const pCurve = [
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(Math.cos(a) * len * 0.55 * Math.sin(tilt), len * 0.45 * Math.cos(tilt), Math.sin(a) * len * 0.55 * Math.sin(tilt)),
          new THREE.Vector3(Math.cos(a) * len * Math.sin(tilt), len * Math.cos(tilt) + 0.06, Math.sin(a) * len * Math.sin(tilt))
        ];
        astralLotusGroup.add(new THREE.Mesh(
          createSculptedBladeGeometry(pCurve, wid * 0.5, wid, 0.045, 0.02, 7, 0),
          ring === 0 ? matGeodeCrystal : matSacredCore
        ));
      }
    }
    const lotusHeartJewel = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), matSacredCore);
    lotusHeartJewel.position.y = 0.16;
    astralLotusGroup.add(lotusHeartJewel);

    // 14 Wind-Swept Tapered Hair Blades
    const hairSpecs = [
      [[-0.22, 2.18, 0.52], [-0.88, 2.02, 0.44], [-1.68, 1.48, 0.30], [-2.55, 0.65, 0.22], [-3.25, -0.35, 0.18]],
      [[-0.15, 2.25, 0.54], [-0.95, 2.34, 0.42], [-1.92, 1.96, 0.28], [-2.85, 1.22, 0.20], [-3.62, 0.28, 0.22]],
      [[-0.32, 1.98, 0.48], [-1.05, 1.62, 0.38], [-1.82, 0.92, 0.26], [-2.48, -0.05, 0.18], [-2.95, -1.05, 0.16]],
      [[-0.28, 1.78, 0.46], [-0.78, 1.25, 0.38], [-1.32, 0.52, 0.30], [-1.75, -0.35, 0.22]],
      [[-0.10, 2.28, 0.52], [-0.72, 2.58, 0.36], [-1.65, 2.45, 0.24], [-2.58, 1.92, 0.20]],
      [[-0.38, 1.88, 0.42], [-1.25, 1.38, 0.30], [-2.18, 0.55, 0.24], [-3.05, -0.58, 0.22]],
      [[0.22, 2.18, 0.52], [0.92, 2.05, 0.44], [1.78, 1.52, 0.32], [2.68, 0.72, 0.24], [3.42, -0.22, 0.22]],
      [[0.15, 2.25, 0.54], [1.02, 2.38, 0.42], [2.04, 2.02, 0.30], [2.98, 1.32, 0.22], [3.75, 0.42, 0.25]],
      [[0.32, 1.98, 0.48], [1.12, 1.65, 0.38], [1.92, 0.98, 0.28], [2.62, 0.05, 0.20], [3.15, -0.92, 0.18]],
      [[0.28, 1.78, 0.46], [0.82, 1.28, 0.38], [1.38, 0.58, 0.30], [1.85, -0.28, 0.22]],
      [[0.10, 2.28, 0.52], [0.78, 2.60, 0.36], [1.72, 2.48, 0.24], [2.68, 1.98, 0.22]],
      [[0.38, 1.88, 0.42], [1.32, 1.42, 0.30], [2.28, 0.62, 0.24], [3.18, -0.48, 0.24]],
      [[-0.18, 2.08, 0.68], [-0.42, 1.82, 0.66], [-0.48, 1.42, 0.58], [-0.40, 1.05, 0.48]],
      [[0.18, 2.08, 0.68], [0.42, 1.82, 0.66], [0.48, 1.42, 0.58], [0.40, 1.05, 0.48]]
    ];

    hairSpecs.forEach((chain, idx) => {
      const pts3D = chain.map(([x, y, off]) => surfacePointFront(x, y, off));
      const hairMesh = new THREE.Mesh(
        createSculptedBladeGeometry(pts3D, idx >= 12 ? 0.11 : 0.21, 0.03, 0.075, 0.015, 16, (idx % 2 === 0 ? 1 : -1) * 0.55),
        idx % 3 === 1 ? matHagoromoAura : matMaidenSilk
      );
      hairMesh.castShadow = true;
      maidenSanctumGroup.add(hairMesh);
    });

    // 3D Looping Celestial Hagoromo Scarf & Equatorial Ribbon
    const hagoromoPts = [
      new THREE.Vector3(-3.9, -2.6, 3.8),
      new THREE.Vector3(-3.2, -0.8, 4.9),
      new THREE.Vector3(-1.65, 0.85, 5.65),
      new THREE.Vector3(-1.05, 2.35, 5.25),
      new THREE.Vector3(0.0, 3.35, 4.55),
      new THREE.Vector3(1.05, 2.35, 5.25),
      new THREE.Vector3(1.65, 0.85, 5.65),
      new THREE.Vector3(3.25, -0.75, 4.9),
      new THREE.Vector3(4.15, -2.45, 3.7)
    ];
    maidenSanctumGroup.add(new THREE.Mesh(
      createSculptedBladeGeometry(hagoromoPts, 0.18, 0.18, 0.045, 0.045, 40, Math.PI * 0.85),
      matHagoromoAura
    ));

    const hagoromoWrapPts = [];
    for (let i = 0; i <= 24; i++) {
      const u = i / 24;
      const ang = -Math.PI * 0.28 + u * Math.PI * 1.56;
      const r = MOON_RADIUS + 1.05 + Math.sin(u * Math.PI * 3) * 0.28;
      hagoromoWrapPts.push(new THREE.Vector3(
        Math.sin(ang) * r,
        -1.35 + Math.cos(u * Math.PI * 2) * 0.85,
        -Math.cos(ang) * r
      ));
    }
    maidenSanctumGroup.add(new THREE.Mesh(
      createSculptedBladeGeometry(hagoromoWrapPts, 0.12, 0.12, 0.035, 0.035, 34, Math.PI * 1.2),
      matHagoromoAura
    ));

    // 11-Pleat Flowing Robe Dissolving into Floating Spirit Feathers
    const pleatCount = 11;
    for (let i = 0; i < pleatCount; i++) {
      const u = (i / (pleatCount - 1)) * 2 - 1;
      const pleatPts = [
        surfacePointFront(u * 0.42, 0.05, 0.34),
        surfacePointFront(u * 0.97, -0.95, 0.38 + (i % 2) * 0.08),
        surfacePointFront(u * 2.00, -2.15, 0.32 + (i % 2) * 0.07),
        surfacePointFront((u * 2.95 + Math.sin(i * 1.7) * 0.22) * 0.88, -3.35 - Math.cos(u * Math.PI * 0.5) * 0.65, 0.22)
      ];
      const pleatMesh = new THREE.Mesh(
        createSculptedBladeGeometry(pleatPts, 0.22, 0.04, 0.085, 0.02, 14, u * 0.35),
        i % 2 === 1 ? matMaidenSilk : matMaidenAlabaster
      );
      pleatMesh.castShadow = true;
      maidenSanctumGroup.add(pleatMesh);

      const featherStart = pleatPts[3];
      const featherPts = [
        featherStart.clone(),
        featherStart.clone().add(new THREE.Vector3(u * 0.35, -0.65, 0.35)),
        featherStart.clone().add(new THREE.Vector3(u * 0.65, -1.45, 0.55))
      ];
      maidenSanctumGroup.add(new THREE.Mesh(
        createSculptedBladeGeometry(featherPts, 0.11, 0.015, 0.03, 0.01, 8, u * 0.8),
        matHagoromoAura
      ));
    }

    // 3 Counter-Rotating Gyroscopic Astrolabe Mandala Halos, 4 Crown Plumes & 196 Hitodama Wisps
    const halosMasterGroup = new THREE.Group();
    moonSystemGroup.add(halosMasterGroup);

    function createAstrolabeHaloRing(radius, thickness, segments, spikeCount, matPrimary, matAccent, hasCrescentCrest = false) {
      const ringGroup = new THREE.Group();
      ringGroup.add(new THREE.Mesh(new THREE.TorusGeometry(radius, thickness, 4, segments), matPrimary));
      ringGroup.add(new THREE.Mesh(new THREE.TorusGeometry(radius - 0.38, thickness * 0.55, 4, segments), matAccent));

      const spikeGeo = createQuartzCrystalGeometry(thickness * 2.2, 0.85, 4);
      const sigilGeo = new THREE.OctahedronGeometry(0.18, 0);

      for (let i = 0; i < spikeCount; i++) {
        const a = (i / spikeCount) * Math.PI * 2;
        const cx = Math.cos(a) * radius;
        const cy = Math.sin(a) * radius;
        if (i % 2 === 0) {
          const spike = new THREE.Mesh(spikeGeo, matPrimary);
          spike.position.set(cx, cy, 0);
          spike.rotation.z = a - Math.PI / 2;
          if (i % 4 === 0) spike.scale.set(1.35, 1.55, 1.35);
          ringGroup.add(spike);
        } else {
          const sigil = new THREE.Mesh(sigilGeo, matAccent);
          sigil.position.set(Math.cos(a) * (radius + 0.42), Math.sin(a) * (radius + 0.42), 0);
          sigil.rotation.z = a;
          ringGroup.add(sigil);
        }
      }

      if (hasCrescentCrest) {
        const crestPts = [];
        for (let i = 0; i <= 12; i++) {
          const ang = -Math.PI * 0.72 + (i / 12) * (Math.PI * 1.44);
          crestPts.push(new THREE.Vector3(Math.sin(ang) * 0.95, radius + 0.85 + Math.cos(ang) * 0.75, 0));
        }
        ringGroup.add(new THREE.Mesh(
          createSculptedBladeGeometry(crestPts, 0.03, 0.03, 0.025, 0.025, 14, 0),
          matSacredCore
        ));
      }

      return ringGroup;
    }

    const haloRing1 = createAstrolabeHaloRing(7.45, 0.065, 48, 16, matSacredHalo, matSacredHaloSecondary, true);
    haloRing1.rotation.set(0.28, 0.18, 0.0);
    const haloRing2 = createAstrolabeHaloRing(9.05, 0.055, 56, 24, matSacredHaloSecondary, matSacredHalo, false);
    haloRing2.rotation.set(-0.62, 0.42, 0.25);
    const haloRing3 = createAstrolabeHaloRing(10.75, 0.048, 64, 16, matSacredHalo, matGeodeCrystal, true);
    haloRing3.rotation.set(1.12, -0.32, 0.15);
    halosMasterGroup.add(haloRing1, haloRing2, haloRing3);

    const crownPlumeGroup = new THREE.Group();
    moonSystemGroup.add(crownPlumeGroup);
    for (let p = 0; p < 4; p++) {
      const baseAngle = (p / 4) * Math.PI * 2 + Math.PI / 4;
      const plumePts = [];
      for (let s = 0; s <= 14; s++) {
        const u = s / 14;
        const spiralA = baseAngle + u * Math.PI * 1.65;
        const rad = THREE.MathUtils.lerp(MOON_RADIUS + 0.35, 1.35, Math.pow(u, 0.75)) + Math.sin(u * Math.PI) * 1.45;
        const y = THREE.MathUtils.lerp(-1.2, 8.8, u);
        plumePts.push(new THREE.Vector3(Math.cos(spiralA) * rad, y, Math.sin(spiralA) * rad));
      }
      crownPlumeGroup.add(new THREE.Mesh(
        createSculptedBladeGeometry(plumePts, 0.24, 0.02, 0.05, 0.01, 22, Math.PI * 1.5),
        matHagoromoAura
      ));
    }

    const WISP_COUNT = 196;
    const wispGeo = createQuartzCrystalGeometry(0.13, 0.52, 4);
    const wispMat = new THREE.MeshBasicMaterial({ color: 0xa5f3fc, transparent: true, opacity: 0.9 });
    const wispInstanced = new THREE.InstancedMesh(wispGeo, wispMat, WISP_COUNT);
    const wispData = [];
    for (let i = 0; i < WISP_COUNT; i++) {
      wispData.push({
        orbitRadius: 6.4 + hash3(i, 1, 9) * 6.8,
        speed: (0.22 + hash3(i, 2, 9) * 0.45) * (i % 2 === 0 ? 1 : -1),
        phase: hash3(i, 3, 9) * Math.PI * 2,
        tiltX: (hash3(i, 4, 9) - 0.5) * 1.85,
        tiltZ: (hash3(i, 5, 9) - 0.5) * 1.85,
        bobFreq: 1.4 + hash3(i, 6, 9) * 2.2,
        scale: 0.42 + hash3(i, 7, 9) * 0.95
      });
    }
    moonSystemGroup.add(wispInstanced);

    // =========================================================================
    // 6. DISCONNECTED FLOATING MOON FRAGMENT ABOVE STONE PAVEMENT (-17.5, 5.6, 10.5)
    // =========================================================================
    const fragmentGroup = new THREE.Group();
    fragmentGroup.position.copy(FRAGMENT_BASE_POS);
    scene.add(fragmentGroup);

    let fragmentRuneRing = null;

    function createFloatingFragmentAboveTiles() {
      const geo = new THREE.IcosahedronGeometry(2.85, 3);
      const nonIdx = geo.toNonIndexed();
      const pos = nonIdx.attributes.position;

      const baseRGB = [];
      const veinW = [];
      const colors = new Float32Array(pos.count * 3);
      const v = new THREE.Vector3();
      const tempCol = new THREE.Color();

      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i);
        const dir = v.clone().normalize();
        const biome = sampleCelestialLunarBiome(dir.x, dir.y, dir.z);

        let r = 2.75 + biome.height * 0.88;
        if (dir.y < -0.12 || dir.x > 0.42) {
          r *= 0.72 + Math.abs(fbm3(dir.x * 5, dir.y * 5, dir.z * 5, 2)) * 0.22;
        }
        v.copy(dir).multiplyScalar(r);
        pos.setXYZ(i, v.x, v.y, v.z);

        let w = computeLunarVertexColor(biome, tempCol);
        if (dir.y < -0.22 || dir.x > 0.48) w = Math.max(w, 0.68);

        baseRGB.push(tempCol.r, tempCol.g, tempCol.b);
        veinW.push(w);

        colors[i * 3]     = THREE.MathUtils.lerp(tempCol.r, COL_VEIN_DEFAULT.r, w);
        colors[i * 3 + 1] = THREE.MathUtils.lerp(tempCol.g, COL_VEIN_DEFAULT.g, w);
        colors[i * 3 + 2] = THREE.MathUtils.lerp(tempCol.b, COL_VEIN_DEFAULT.b, w);
      }

      nonIdx.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      nonIdx.computeVertexNormals();
      registerDynamicVertexColors(nonIdx, veinW, baseRGB);

      const chunkMesh = new THREE.Mesh(nonIdx, matMoonCrust);
      chunkMesh.castShadow = true;
      chunkMesh.receiveShadow = true;
      fragmentGroup.add(chunkMesh);

      // Jagged underside crystal geode spires
      const spireGeo = createQuartzCrystalGeometry(0.24, 1.45, 6);
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const rad = 0.4 + hash3(i, 2, 3) * 1.35;
        const spire = new THREE.Mesh(spireGeo, i % 3 === 0 ? matSacredCore : matGeodeCrystal);
        spire.position.set(Math.cos(a) * rad, -1.25 - hash3(i, 4, 5) * 0.35, Math.sin(a) * rad);
        const aim = new THREE.Vector3(Math.cos(a) * 0.48 + 0.15, -0.95, Math.sin(a) * 0.48).normalize();
        spire.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), aim);
        spire.scale.setScalar(0.6 + hash3(i, 6, 7) * 0.8);
        spire.castShadow = true;
        fragmentGroup.add(spire);
      }

      // Tilted orbiting ring of rune shards
      fragmentRuneRing = createAstrolabeHaloRing(4.05, 0.042, 32, 12, matSacredHaloSecondary, matSacredHalo, false);
      fragmentRuneRing.rotation.set(0.45, 0.2, -0.32);
      fragmentGroup.add(fragmentRuneRing);

      geo.dispose();
    }
    createFloatingFragmentAboveTiles();

    // Rotating Etched Sacred Levitation Rune Sigil on Stone Pavement at (-17.5, 0.22, 10.5)
    const levitationSigilGroup = new THREE.Group();
    levitationSigilGroup.position.set(-17.5, 0.22, 10.5);
    scene.add(levitationSigilGroup);

    const sigilOuterRing = new THREE.Mesh(new THREE.TorusGeometry(3.45, 0.065, 4, 36), matSacredHalo);
    sigilOuterRing.rotation.x = Math.PI / 2;
    levitationSigilGroup.add(sigilOuterRing);

    const sigilInnerRing = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.048, 4, 24), matSacredHaloSecondary);
    sigilInnerRing.rotation.x = Math.PI / 2;
    levitationSigilGroup.add(sigilInnerRing);

    const sigilStarA = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.32, 4), matSacredCore);
    sigilStarA.rotation.x = -Math.PI / 2;
    const sigilStarB = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.32, 4), matSacredCore);
    sigilStarB.rotation.x = -Math.PI / 2;
    sigilStarB.rotation.z = Math.PI / 4;
    levitationSigilGroup.add(sigilStarA, sigilStarB);

    const tileRuneNodeGeo = new THREE.OctahedronGeometry(0.16, 0);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const node = new THREE.Mesh(tileRuneNodeGeo, i % 2 === 0 ? matSacredCore : matSacredHalo);
      node.position.set(Math.cos(a) * 2.9, 0.03, Math.sin(a) * 2.9);
      node.scale.set(1.0, 0.35, 1.0);
      levitationSigilGroup.add(node);
    }

    // Upward-Spiraling Double-Helix Stream of 120 Instanced Astral Wisps (-17.5, 5.6, 10.5 -> 0, 14.5, 0)
    const DUST_COUNT = 120;
    const dustGeo = createQuartzCrystalGeometry(0.11, 0.46, 4);
    const dustMat = new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.88 });
    const dustInstanced = new THREE.InstancedMesh(dustGeo, dustMat, DUST_COUNT);
    const dustData = [];
    for (let i = 0; i < DUST_COUNT; i++) {
      dustData.push({
        t: i / DUST_COUNT,
        speed: 0.07 + (i % 7) * 0.009,
        strand: i % 2 === 0 ? 0 : Math.PI,
        jitter: (hash3(i, 8, 2) - 0.5) * 0.55,
        scale: 0.5 + hash3(i, 9, 3) * 0.95
      });
    }
    scene.add(dustInstanced);

    // =========================================================================
    // 7. CLASSICAL SANCTUARY PLATFORM & INSTANCED BEVELED PAVEMENT TILES
    // =========================================================================
    const PLATFORM_RADIUS = 34;
    const platformGroup = new THREE.Group();
    scene.add(platformGroup);

    const mainSlab = new THREE.Mesh(new THREE.CylinderGeometry(PLATFORM_RADIUS, PLATFORM_RADIUS + 1.4, 2.2, 24), matStoneDark);
    mainSlab.position.y = -1.1;
    mainSlab.receiveShadow = true;
    platformGroup.add(mainSlab);

    const underTier1 = new THREE.Mesh(new THREE.CylinderGeometry(PLATFORM_RADIUS - 3.5, PLATFORM_RADIUS - 7.5, 4.5, 16), matStoneRuin);
    underTier1.position.y = -4.4;
    platformGroup.add(underTier1);

    const underTier2 = new THREE.Mesh(new THREE.CylinderGeometry(PLATFORM_RADIUS - 10, 8.5, 7.5, 12), matStoneDark);
    underTier2.position.y = -10.2;
    platformGroup.add(underTier2);

    const dais1 = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 9.6, 0.7, 16), matStoneRuin);
    dais1.position.y = 0.35;
    dais1.receiveShadow = true;
    dais1.castShadow = true;
    platformGroup.add(dais1);

    const dais2 = new THREE.Mesh(new THREE.CylinderGeometry(5.8, 6.6, 0.6, 16), matStonePillar);
    dais2.position.y = 1.0;
    dais2.receiveShadow = true;
    dais2.castShadow = true;
    platformGroup.add(dais2);

    const daisRing = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.12, 6, 32), matSacredHalo);
    daisRing.rotation.x = Math.PI / 2;
    daisRing.position.y = 1.32;
    platformGroup.add(daisRing);

    const daisInnerRing = new THREE.Mesh(new THREE.TorusGeometry(3.1, 0.08, 4, 24), matSacredCore);
    daisInnerRing.rotation.x = Math.PI / 2;
    daisInnerRing.position.y = 1.34;
    platformGroup.add(daisInnerRing);

    function createInstancedPavedTiles() {
      const tileGeo = new THREE.CylinderGeometry(1.15, 1.24, 0.28, 4);
      tileGeo.rotateY(Math.PI / 4);

      const tileTransforms = [];
      const dummy = new THREE.Object3D();

      for (let r = 10.2; r <= 32.8; r += 2.15) {
        const circumference = 2 * Math.PI * r;
        const count = Math.floor(circumference / 2.25);
        for (let i = 0; i < count; i++) {
          if (r > 30 && hash3(r, i, 1) > 0.86) continue;
          const angle = (i / count) * Math.PI * 2 + (r * 0.05);
          const x = Math.cos(angle) * r;
          const z = Math.sin(angle) * r;
          const y = 0.04 + (hash3(x, z, 2) - 0.5) * 0.12;
          tileTransforms.push({ x, y, z, angle, r });
        }
      }

      const instancedTiles = new THREE.InstancedMesh(tileGeo, matTileBase, tileTransforms.length);
      instancedTiles.receiveShadow = true;
      instancedTiles.castShadow = true;

      const palette = [
        new THREE.Color(0x475569),
        new THREE.Color(0x525e70),
        new THREE.Color(0x64748b),
        new THREE.Color(0x3b4658),
        new THREE.Color(0x748296)
      ];

      for (let i = 0; i < tileTransforms.length; i++) {
        const t = tileTransforms[i];
        dummy.position.set(t.x, t.y, t.z);
        dummy.rotation.set(
          (hash3(t.x, t.z, 3) - 0.5) * 0.045,
          -t.angle,
          (hash3(t.x, t.z, 4) - 0.5) * 0.045
        );
        dummy.scale.set(0.88 + hash3(t.x, t.z, 5) * 0.22, 1, 0.88 + hash3(t.x, t.z, 6) * 0.22);
        dummy.updateMatrix();
        instancedTiles.setMatrixAt(i, dummy.matrix);

        const cIdx = Math.floor(hash3(t.x, t.z, 7) * palette.length);
        instancedTiles.setColorAt(i, palette[cIdx]);
      }

      instancedTiles.instanceMatrix.needsUpdate = true;
      if (instancedTiles.instanceColor) instancedTiles.instanceColor.needsUpdate = true;
      platformGroup.add(instancedTiles);
    }
    createInstancedPavedTiles();

    // =========================================================================
    // 8. 16-FLUTE GREEK/ROMAN PILLARS, COLONNADE, RUINS & 420-STAR SKYFIELD
    // =========================================================================
    function createFlutedShaftGeometry(radiusBottom, radiusTop, height, flutes = 16, heightSegs = 6) {
      const radialSegs = flutes * 3;
      const positions = [];
      const indices = [];

      for (let yIdx = 0; yIdx <= heightSegs; yIdx++) {
        const v = yIdx / heightSegs;
        const y = v * height;
        const entasis = Math.sin(v * Math.PI) * 0.04;
        const baseR = THREE.MathUtils.lerp(radiusBottom, radiusTop, v) + entasis;

        for (let rIdx = 0; rIdx <= radialSegs; rIdx++) {
          const u = rIdx / radialSegs;
          const theta = u * Math.PI * 2;
          const flutePhase = rIdx % 3;
          const fluteIndent = (flutePhase === 1 || flutePhase === 2) ? -0.095 : 0.015;
          const r = baseR + fluteIndent;
          positions.push(Math.cos(theta) * r, y, Math.sin(theta) * r);
        }
      }

      const stride = radialSegs + 1;
      for (let yIdx = 0; yIdx < heightSegs; yIdx++) {
        for (let rIdx = 0; rIdx < radialSegs; rIdx++) {
          const a = yIdx * stride + rIdx;
          const b = a + stride;
          const c = b + 1;
          const d = a + 1;
          indices.push(a, d, b, b, d, c);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setIndex(indices);
      const nonIndexed = geo.toNonIndexed();
      nonIndexed.computeVertexNormals();
      geo.dispose();
      return nonIndexed;
    }

    function createAtticBaseGeometry() {
      const pts = [
        new THREE.Vector2(1.48, 0.0),
        new THREE.Vector2(1.52, 0.22),
        new THREE.Vector2(1.36, 0.42),
        new THREE.Vector2(1.22, 0.56),
        new THREE.Vector2(1.34, 0.72),
        new THREE.Vector2(1.28, 0.88),
        new THREE.Vector2(1.06, 1.02)
      ];
      return new THREE.LatheGeometry(pts, 16);
    }

    const sharedCapNeckGeo = new THREE.TorusGeometry(0.92, 0.1, 6, 16);
    const sharedCapBellGeo = new THREE.CylinderGeometry(1.35, 0.92, 1.15, 12);
    const sharedCapLeafGeo = new THREE.ConeGeometry(0.32, 0.95, 4);
    const sharedCapVoluteGeo = new THREE.TorusGeometry(0.28, 0.11, 5, 8);
    const sharedCapAbacusGeo = new THREE.BoxGeometry(2.85, 0.34, 2.85);

    function createCapitalGroup() {
      const cap = new THREE.Group();
      const neck = new THREE.Mesh(sharedCapNeckGeo, matStonePillar);
      neck.rotation.x = Math.PI / 2;
      cap.add(neck);

      const bell = new THREE.Mesh(sharedCapBellGeo, matStonePillar);
      bell.position.y = 0.6;
      bell.castShadow = true;
      cap.add(bell);

      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const leaf = new THREE.Mesh(sharedCapLeafGeo, matStonePillar);
        leaf.position.set(Math.cos(a) * 1.05, 0.55, Math.sin(a) * 1.05);
        leaf.rotation.y = -a;
        leaf.rotation.z = -0.32;
        cap.add(leaf);
      }

      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const vol = new THREE.Mesh(sharedCapVoluteGeo, matStonePillar);
        vol.position.set(Math.cos(a) * 1.38, 1.18, Math.sin(a) * 1.38);
        vol.rotation.y = -a + Math.PI / 2;
        cap.add(vol);
      }

      const abacus = new THREE.Mesh(sharedCapAbacusGeo, matStonePillar);
      abacus.position.y = 1.42;
      abacus.castShadow = true;
      abacus.receiveShadow = true;
      cap.add(abacus);

      return cap;
    }

    const pillarColonnade = new THREE.Group();
    scene.add(pillarColonnade);

    const PILLAR_COUNT = 16;
    const COLONNADE_RADIUS = 27.5;
    const FULL_SHAFT_H = 10.6;

    const fullShaftGeo = createFlutedShaftGeometry(1.06, 0.92, FULL_SHAFT_H, 16, 6);
    const brokenShaftGeo = createFlutedShaftGeometry(1.06, 0.98, 5.4, 16, 4);
    const atticBaseGeo = createAtticBaseGeometry();
    const plinthLowerGeo = new THREE.BoxGeometry(3.4, 0.55, 3.4);
    const plinthUpperGeo = new THREE.BoxGeometry(2.95, 0.42, 2.95);
    const brokenTopJagGeo = new THREE.DodecahedronGeometry(0.95, 0);

    const pillarPositions = [];
    const brokenSet = new Set([2, 6, 7, 11, 14]);

    for (let i = 0; i < PILLAR_COUNT; i++) {
      const angle = (i / PILLAR_COUNT) * Math.PI * 2;
      const px = Math.cos(angle) * COLONNADE_RADIUS;
      const pz = Math.sin(angle) * COLONNADE_RADIUS;
      pillarPositions.push({ x: px, z: pz, angle, broken: brokenSet.has(i) });

      const pGroup = new THREE.Group();
      pGroup.position.set(px, 0.15, pz);
      pGroup.rotation.y = -angle;

      const pl1 = new THREE.Mesh(plinthLowerGeo, matStoneRuin);
      pl1.position.y = 0.275;
      pl1.castShadow = true;
      pl1.receiveShadow = true;
      pGroup.add(pl1);

      const pl2 = new THREE.Mesh(plinthUpperGeo, matStonePillar);
      pl2.position.y = 0.76;
      pl2.castShadow = true;
      pl2.receiveShadow = true;
      pGroup.add(pl2);

      const base = new THREE.Mesh(atticBaseGeo, matStonePillar);
      base.position.y = 0.97;
      base.castShadow = true;
      base.receiveShadow = true;
      pGroup.add(base);

      if (!brokenSet.has(i)) {
        const shaft = new THREE.Mesh(fullShaftGeo, matStonePillar);
        shaft.position.y = 1.98;
        shaft.castShadow = true;
        shaft.receiveShadow = true;
        pGroup.add(shaft);

        const cap = createCapitalGroup();
        cap.position.y = 1.98 + FULL_SHAFT_H;
        pGroup.add(cap);
      } else {
        const bShaft = new THREE.Mesh(brokenShaftGeo, matStonePillar);
        bShaft.position.y = 1.98;
        bShaft.castShadow = true;
        bShaft.receiveShadow = true;
        pGroup.add(bShaft);

        const jag = new THREE.Mesh(brokenTopJagGeo, matStoneRuin);
        jag.position.set(0, 7.3, 0);
        jag.scale.set(1.0, 0.45, 1.0);
        pGroup.add(jag);
      }

      pillarColonnade.add(pGroup);
    }

    for (let i = 0; i < PILLAR_COUNT; i++) {
      const next = (i + 1) % PILLAR_COUNT;
      if (!pillarPositions[i].broken && !pillarPositions[next].broken) {
        const p1 = pillarPositions[i];
        const p2 = pillarPositions[next];
        const midX = (p1.x + p2.x) * 0.5;
        const midZ = (p1.z + p2.z) * 0.5;
        const dist = Math.hypot(p2.x - p1.x, p2.z - p1.z);

        const beam = new THREE.Mesh(new THREE.BoxGeometry(dist + 1.2, 1.35, 2.3), matStonePillar);
        beam.position.set(midX, 14.75, midZ);
        beam.rotation.y = -Math.atan2(p2.z - p1.z, p2.x - p1.x);
        beam.castShadow = true;
        beam.receiveShadow = true;
        pillarColonnade.add(beam);

        const cornice = new THREE.Mesh(new THREE.BoxGeometry(dist + 1.5, 0.45, 2.75), matStoneRuin);
        cornice.position.set(midX, 15.65, midZ);
        cornice.rotation.y = beam.rotation.y;
        cornice.castShadow = true;
        pillarColonnade.add(cornice);
      }
    }

    const ruinsGroup = new THREE.Group();
    scene.add(ruinsGroup);

    const drumGeo = createFlutedShaftGeometry(1.02, 1.0, 2.2, 16, 2);
    const drumSpots = [
      { x: -16, z: 18, ry: 0.5, rx: Math.PI / 2 },
      { x: -13.5, z: 20.2, ry: 1.2, rx: Math.PI / 2 },
      { x: 18, z: 16, ry: -0.7, rx: Math.PI / 2 },
      { x: -21, z: -14, ry: 0.3, rx: Math.PI / 2 },
      { x: 11, z: -22, ry: 1.8, rx: Math.PI / 2 }
    ];
    for (const d of drumSpots) {
      const drum = new THREE.Mesh(drumGeo, matStonePillar);
      drum.position.set(d.x, 1.05, d.z);
      drum.rotation.set(d.rx, d.ry, 0);
      drum.castShadow = true;
      drum.receiveShadow = true;
      ruinsGroup.add(drum);
    }

    for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const sGroup = new THREE.Group();
      sGroup.rotation.y = a;
      for (let step = 0; step < 5; step++) {
        const w = 8.5 - step * 0.4;
        const stepMesh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.65, 1.5), matStoneRuin);
        stepMesh.position.set(0, -step * 0.58 - 0.15, PLATFORM_RADIUS + 0.6 + step * 1.45);
        stepMesh.rotation.z = (hash3(a, step, 9) - 0.5) * 0.06;
        stepMesh.castShadow = true;
        stepMesh.receiveShadow = true;
        sGroup.add(stepMesh);
      }
      ruinsGroup.add(sGroup);
    }

    const obeliskSpots = [
      { x: -34, z: -22, h: 13, tilt: 0.12 },
      { x: 35, z: 20, h: 11, tilt: -0.09 },
      { x: -30, z: 26, h: 9.5, tilt: 0.15 },
      { x: 32, z: -26, h: 14, tilt: -0.07 }
    ];
    for (const ob of obeliskSpots) {
      const obMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 1.35, ob.h, 4), matStoneDark);
      obMesh.position.set(ob.x, ob.h * 0.35 - 2, ob.z);
      obMesh.rotation.z = ob.tilt;
      obMesh.castShadow = true;
      ruinsGroup.add(obMesh);
    }

  const wispDummy = new THREE.Object3D();
  const dustDummy = new THREE.Object3D();
  const upAxis = new THREE.Vector3(0,1,0);
  const dustDirection = new THREE.Vector3(0.75,0.58,-0.32).normalize();
  let spiritPhase = 0;
  const spiritualResonance = 1;
  const fractureAmount = 0;
  // A single cheap floor under the decorative instanced tiles (avoid per-frame
  // raycasts against hundreds of tiles). Keep the two stepped dais floors.
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(33.8, 33.8, 0.04, 24),
    new THREE.MeshBasicMaterial({ visible: false }));
  floor.position.y = 0.18;
  floor.name = 'moon-sanctum-walkable-floor';
  scene.add(floor);
  const colliders = [];
  // Only ground-level pillars are solid. Do not turn the floating moon,
  // underside, dust, decorative lintels or distant scenery into floors.
  for (const p of pillarPositions) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 6, 12),
      new THREE.MeshBasicMaterial({ visible: false }));
    mesh.position.set(p.x, 3, p.z);
    mesh.name = 'moon-sanctum-pillar-collider';
    cameraRoot.add(mesh);
    colliders.push(mesh);
  }
  // The fallen column drums are authored architecture, not random rubble.
  for (const p of drumSpots) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.0, 2.2),
      new THREE.MeshBasicMaterial({ visible: false }));
    mesh.position.set(p.x, 1, p.z);
    cameraRoot.add(mesh);
    colliders.push(mesh);
  }
  scene.updateWorldMatrix(true, true);
  return { root: scene, cameraRoot, site: { ...site }, floors: [floor, dais1, dais2], colliders, fragmentGroup, fragmentLocalPosition: FRAGMENT_BASE_POS.clone(),
    setFragmentQuestVisible(visible) {
      fragmentGroup.visible = visible;
      levitationSigilGroup.visible = visible;
      fragLight.visible = visible;
      dustInstanced.visible = visible;
    },

    update(dt, t) {
      const resFactor = Math.max(0.08, spiritualResonance);
      spiritPhase += dt * resFactor;

      // 2. 4-Piece Spiritual Moon, Sacred Merkaba Core & Astral Lotus
      moonSystemGroup.position.y = 14.5 + Math.sin(t * 0.72) * 0.35;
      moonBodyGroup.rotation.y = Math.sin(t * 0.2) * 0.14;

      merkabaUp.rotation.y = spiritPhase * 0.75;
      merkabaUp.rotation.x = spiritPhase * 0.35;
      merkabaDown.rotation.y = -spiritPhase * 0.75;
      merkabaDown.rotation.z = spiritPhase * 0.35;
      innerStarLotus.rotation.y = spiritPhase * 1.15;
      innerStarLotus.scale.setScalar(1.0 + Math.sin(spiritPhase * 3.0) * 0.12 * resFactor);

      const pulseWave = 0.88 + Math.sin(spiritPhase * 2.6) * 0.16;
      matSacredCore.emissiveIntensity = (0.7 + spiritualResonance * 1.85) * pulseWave;
      matGeodeCrystal.emissiveIntensity = (0.55 + spiritualResonance * 1.35) * pulseWave;
      matSacredHalo.emissiveIntensity = 0.45 + spiritualResonance * 1.15;
      matSacredHaloSecondary.emissiveIntensity = 0.35 + spiritualResonance * 0.85;
      matHagoromoAura.emissiveIntensity = 0.4 + spiritualResonance * 1.1;

      moonCoreLight.intensity = (25 + spiritualResonance * 52) * pulseWave + fractureAmount * 45;
      lotusFaceLight.intensity = (8 + spiritualResonance * 18) * pulseWave;
      fragLight.intensity = (16 + spiritualResonance * 26) * pulseWave;

      astralLotusGroup.rotation.y = spiritPhase * 0.85;
      astralLotusGroup.position.y = lotusCenterPos.y + Math.sin(spiritPhase * 2.4) * 0.08;
      astralLotusGroup.scale.setScalar(0.94 + Math.sin(spiritPhase * 3.2) * 0.08 * Math.min(1.5, spiritualResonance));

      // Razor-thin 0.045 gap when 0% United up to 2.545 at 100% Split
      const gap = 0.045 + fractureAmount * 2.50;
      for (let i = 0; i < moonQuadrants.length; i++) {
        const q = moonQuadrants[i];
        q.position.copy(q.userData.splitDir).multiplyScalar(gap);
      }

      // 3. Gyroscopic Astrolabe Halos, Crown Plumes & 196 Hitodama Wisps
      haloRing1.rotation.z = spiritPhase * 0.24;
      haloRing1.rotation.y = 0.18 + Math.sin(spiritPhase * 0.4) * 0.12;
      haloRing2.rotation.z = -spiritPhase * 0.32;
      haloRing2.rotation.x = -0.62 + Math.cos(spiritPhase * 0.35) * 0.14;
      haloRing3.rotation.z = spiritPhase * 0.19;
      haloRing3.rotation.y = -0.32 + Math.sin(spiritPhase * 0.28) * 0.18;
      crownPlumeGroup.rotation.y = spiritPhase * 0.38;

      for (let i = 0; i < WISP_COUNT; i++) {
        const w = wispData[i];
        const ang = w.phase + spiritPhase * w.speed;
        const r = w.orbitRadius + Math.sin(spiritPhase * w.bobFreq + w.phase) * 0.45;
        const wx = Math.cos(ang) * r;
        const wy = Math.sin(ang * 2.0 + w.phase) * 1.85;
        const wz = Math.sin(ang) * r;
        const cosX = Math.cos(w.tiltX), sinX = Math.sin(w.tiltX);

        wispDummy.position.set(wx, wy * cosX - wz * sinX, wy * sinX + wz * cosX);
        wispDummy.rotation.set(spiritPhase * 1.4 + w.phase, ang, w.tiltZ);
        const twinkle = w.scale * (0.65 + 0.45 * Math.sin(spiritPhase * 3.5 + i)) * (0.55 + spiritualResonance * 0.45);
        wispDummy.scale.setScalar(Math.max(0.05, twinkle));
        wispDummy.updateMatrix();
        wispInstanced.setMatrixAt(i, wispDummy.matrix);
      }
      wispInstanced.instanceMatrix.needsUpdate = true;

      // 4. Disconnected Floating Fragment Above Stone Tiles (-17.5, 5.6, 10.5) & Double-Helix Stream
      const fragBobY = 5.6 + Math.sin(t * 0.95) * 0.55;
      fragmentGroup.position.set(FRAGMENT_BASE_POS.x, fragBobY, FRAGMENT_BASE_POS.z);
      fragmentGroup.rotation.y = t * 0.2;
      fragmentGroup.rotation.z = Math.sin(t * 0.5) * 0.07;
      if (fragmentRuneRing) {
        fragmentRuneRing.rotation.z = -spiritPhase * 0.55;
      }

      levitationSigilGroup.rotation.y = spiritPhase * 0.28;

      const streamSpeedBoost = 0.45 + spiritualResonance * 0.85;
      for (let i = 0; i < DUST_COUNT; i++) {
        const d = dustData[i];
        d.t = (d.t + dt * d.speed * streamSpeedBoost) % 1.0;
        const p = d.t;

        const baseX = THREE.MathUtils.lerp(FRAGMENT_BASE_POS.x, 0, p);
        const baseY = THREE.MathUtils.lerp(fragBobY + 0.2, 14.5, p) + Math.sin(p * Math.PI) * 2.85;
        const baseZ = THREE.MathUtils.lerp(FRAGMENT_BASE_POS.z, 0, p);

        const env = Math.sin(p * Math.PI) * 1.45 + 0.22;
        const twistAngle = p * Math.PI * 6.5 - spiritPhase * 2.2 + d.strand;
        const hx = baseX + Math.cos(twistAngle) * env + d.jitter * (1 - p);
        const hy = baseY + Math.sin(twistAngle) * env * 0.45;
        const hz = baseZ + Math.sin(twistAngle) * env + d.jitter * (1 - p);

        dustDummy.position.set(hx, hy, hz);
        dustDummy.quaternion.setFromUnitVectors(upAxis, dustDirection);
        const sc = d.scale * Math.sin(p * Math.PI) * (0.65 + spiritualResonance * 0.4);
        dustDummy.scale.setScalar(Math.max(0.02, sc));
        dustDummy.updateMatrix();
        dustInstanced.setMatrixAt(i, dustDummy.matrix);
      }
      dustInstanced.instanceMatrix.needsUpdate = true;
    }
  };
}
