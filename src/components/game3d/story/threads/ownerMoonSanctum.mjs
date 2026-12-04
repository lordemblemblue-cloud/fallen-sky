// Port of the owner-uploaded spiritual_moon_sanctum_3d_webgpu_viewer.html (2026-12-03).
// Reuse the game's renderer; no HTML controls, duplicate guardian, loose rubble or extra scene.
// The sanctum replaces the old MAP03 lunar altar; runtime supplies its exact terrain height.
export const MOON_SANCTUM_SITE = Object.freeze({ x: -75, z: -330, y: 0, radius: 34 });
export function buildOwnerMoonSanctum(THREE, parent, { site = MOON_SANCTUM_SITE } = {}) {
  const scene = new THREE.Group();
  scene.name = 'Spiritual Moon Sanctum';
  scene.position.set(site.x, site.y, site.z);
  parent.add(scene);
  const cameraRoot = new THREE.Group();
  cameraRoot.name = 'Moon Sanctum Camera Blockers';
  scene.add(cameraRoot);
    function hash3(x, y, z) {
      let h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453123;
      return h - Math.floor(h);
    }

    function fbm3(x, y, z) {
      let value = 0;
      let amp = 0.5;
      let freq = 1.0;
      for (let i = 0; i < 4; i++) {
        value += amp * (Math.sin(x * freq * 1.7 + Math.cos(y * freq * 1.3)) * Math.cos(z * freq * 1.9 + x * 0.7));
        freq *= 2.05;
        amp *= 0.48;
      }
      return value;
    }

    // Deterministic lunar crater displacement
    const CRATERS = [
      { dir: new THREE.Vector3(0.45, 0.55, 0.7).normalize(), r: 0.34, depth: 0.28 },
      { dir: new THREE.Vector3(-0.6, 0.35, 0.72).normalize(), r: 0.28, depth: 0.22 },
      { dir: new THREE.Vector3(0.2, -0.58, 0.78).normalize(), r: 0.32, depth: 0.25 },
      { dir: new THREE.Vector3(-0.48, -0.45, 0.75).normalize(), r: 0.25, depth: 0.20 },
      { dir: new THREE.Vector3(0.75, 0.1, -0.65).normalize(), r: 0.40, depth: 0.32 },
      { dir: new THREE.Vector3(-0.7, -0.2, -0.68).normalize(), r: 0.36, depth: 0.28 },
      { dir: new THREE.Vector3(0.05, 0.82, -0.55).normalize(), r: 0.30, depth: 0.24 },
      { dir: new THREE.Vector3(-0.15, -0.82, -0.55).normalize(), r: 0.33, depth: 0.26 },
      { dir: new THREE.Vector3(0.85, -0.42, 0.3).normalize(), r: 0.26, depth: 0.21 },
      { dir: new THREE.Vector3(-0.85, 0.42, -0.25).normalize(), r: 0.29, depth: 0.24 }
    ];

    function lunarDisplacement(nx, ny, nz) {
      let disp = fbm3(nx * 2.4, ny * 2.4, nz * 2.4) * 0.26;
      const v = new THREE.Vector3(nx, ny, nz);
      for (let i = 0; i < CRATERS.length; i++) {
        const c = CRATERS[i];
        const d = v.distanceTo(c.dir);
        if (d < c.r) {
          const t = d / c.r;
          // Crater bowl + raised rim
          const bowl = (t * t - 1.0) * c.depth;
          const rim = Math.exp(-Math.pow((t - 0.88) * 7.5, 2)) * (c.depth * 0.38);
          disp += bowl + rim;
        }
      }
      return disp;
    }

    // Track all PBR materials so Wireframe Facets toggle works globally
    const toggleableMaterials = [];
    function registerMat(mat) {
      toggleableMaterials.push(mat);
      return mat;
    }
    const matMoonOuter = registerMat(new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.72,
      metalness: 0.12,
      flatShading: true
    }));

    const matMoonInner = registerMat(new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.35,
      roughness: 0.25,
      metalness: 0.4,
      flatShading: true
    }));

    const matMoonCore = registerMat(new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      emissive: 0x38bdf8,
      emissiveIntensity: 2.2,
      roughness: 0.15,
      metalness: 0.1,
      clearcoat: 1.0,
      flatShading: true
    }));

    const matSpiritRelief = registerMat(new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      emissive: 0x67e8f9,
      emissiveIntensity: 0.85,
      roughness: 0.28,
      metalness: 0.25,
      clearcoat: 0.6,
      flatShading: true
    }));

    const matSpiritVein = registerMat(new THREE.MeshStandardMaterial({
      color: 0xa5f3fc,
      emissive: 0x22d3ee,
      emissiveIntensity: 1.6,
      roughness: 0.2,
      metalness: 0.2,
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
      color: 0xffffff, // Tinted per-instance via InstancedMesh.setColorAt
      roughness: 0.82,
      metalness: 0.1,
      flatShading: true
    }));

    const matDragonScale = registerMat(new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.45,
      metalness: 0.35,
      flatShading: true
    }));

    const matDragonAccent = registerMat(new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.4,
      metalness: 0.45,
      flatShading: true
    }));

    const matDragonWingMembrane = registerMat(new THREE.MeshPhysicalMaterial({
      color: 0x0f172a,
      emissive: 0x083344,
      emissiveIntensity: 0.65,
      roughness: 0.35,
      metalness: 0.15,
      transparent: true,
      opacity: 0.86,
      side: THREE.DoubleSide,
      flatShading: true
    }));

    const matDragonEye = registerMat(new THREE.MeshBasicMaterial({
      color: 0x67e8f9
    }));

    // =========================================================================
    // 4. CENTERPIECE: THE 4-PIECE SPIRITUAL MOON
    // =========================================================================
    const moonGroup = new THREE.Group();
    moonGroup.position.set(0, 14.5, 0);
    scene.add(moonGroup);

    const MOON_RADIUS = 5.1;

    // Build 4 interlocking sculpted lunar quadrants from a subdivided icosahedron
    function createLunarQuadrants() {
      const baseGeo = new THREE.IcosahedronGeometry(MOON_RADIUS, 4);
      const nonIndexed = baseGeo.toNonIndexed();
      const pos = nonIndexed.attributes.position;

      // Buckets for 4 quadrants: 0: (+X,+Y), 1: (-X,+Y), 2: (-X,-Y), 3: (+X,-Y)
      const outerVerts = [[], [], [], []];
      const innerVerts = [[], [], [], []];

      const vA = new THREE.Vector3();
      const vB = new THREE.Vector3();
      const vC = new THREE.Vector3();
      const centroid = new THREE.Vector3();

      // Displace vertices deterministically along their normal
      function displacePoint(v) {
        const dir = v.clone().normalize();
        const disp = lunarDisplacement(dir.x, dir.y, dir.z);
        return dir.multiplyScalar(MOON_RADIUS + disp);
      }

      for (let i = 0; i < pos.count; i += 3) {
        vA.fromBufferAttribute(pos, i);
        vB.fromBufferAttribute(pos, i + 1);
        vC.fromBufferAttribute(pos, i + 2);

        centroid.copy(vA).add(vB).add(vC).divideScalar(3);

        // Slight organic wave along the X=0 and Y=0 fracture seams
        const seamX = Math.sin(centroid.y * 0.65 + centroid.z * 0.4) * 0.22;
        const seamY = Math.cos(centroid.x * 0.65 - centroid.z * 0.4) * 0.22;

        const qx = centroid.x >= seamX ? 1 : -1;
        const qy = centroid.y >= seamY ? 1 : -1;
        let qIdx = 0;
        if (qx > 0 && qy > 0) qIdx = 0;
        else if (qx < 0 && qy > 0) qIdx = 1;
        else if (qx < 0 && qy < 0) qIdx = 2;
        else qIdx = 3;

        const pA = displacePoint(vA);
        const pB = displacePoint(vB);
        const pC = displacePoint(vC);

        outerVerts[qIdx].push(pA.x, pA.y, pA.z, pB.x, pB.y, pB.z, pC.x, pC.y, pC.z);

        // Add inner crystalline fracture shell (slightly inset toward core)
        const iA = pA.clone().multiplyScalar(0.82);
        const iB = pB.clone().multiplyScalar(0.82);
        const iC = pC.clone().multiplyScalar(0.82);
        // Reversed winding for inner shell
        innerVerts[qIdx].push(iA.x, iA.y, iA.z, iC.x, iC.y, iC.z, iB.x, iB.y, iB.z);
      }

      // Direction vectors for subtle separation of each quadrant
      const splitDirs = [
        new THREE.Vector3(0.72, 0.68, 0.14).normalize(),
        new THREE.Vector3(-0.72, 0.68, 0.14).normalize(),
        new THREE.Vector3(-0.72, -0.68, -0.14).normalize(),
        new THREE.Vector3(0.72, -0.68, -0.14).normalize()
      ];

      const quadrants = [];
      for (let q = 0; q < 4; q++) {
        const qGroup = new THREE.Group();

        const oGeo = new THREE.BufferGeometry();
        oGeo.setAttribute('position', new THREE.Float32BufferAttribute(outerVerts[q], 3));
        oGeo.computeVertexNormals();
        const oMesh = new THREE.Mesh(oGeo, matMoonOuter);
        oMesh.castShadow = true;
        oMesh.receiveShadow = true;
        qGroup.add(oMesh);

        const iGeo = new THREE.BufferGeometry();
        iGeo.setAttribute('position', new THREE.Float32BufferAttribute(innerVerts[q], 3));
        iGeo.computeVertexNormals();
        const iMesh = new THREE.Mesh(iGeo, matMoonInner);
        qGroup.add(iMesh);

        // Razor-thin default gap (0.045) so it looks like one unified moon with glowing seams
        qGroup.userData.splitDir = splitDirs[q];
        qGroup.position.copy(splitDirs[q]).multiplyScalar(0.045);

        moonGroup.add(qGroup);
        quadrants.push(qGroup);
      }
      baseGeo.dispose();
      nonIndexed.dispose();
      return quadrants;
    }

    const moonQuadrants = createLunarQuadrants();

    // Inner Glowing Crystalline Core (visible through hairline seams & when split)
    const coreGroup = new THREE.Group();
    const coreMain = new THREE.Mesh(new THREE.OctahedronGeometry(2.3, 1), matMoonCore);
    const coreShard1 = new THREE.Mesh(new THREE.OctahedronGeometry(1.5, 0), matMoonInner);
    coreShard1.rotation.set(0.6, 0.8, 0.4);
    coreGroup.add(coreMain, coreShard1);
    moonGroup.add(coreGroup);

    // =========================================================================
    // SPIRITUAL FEMALE LITTLE GIRL RELIEF & ASTRAL VEIN SILHOUETTE
    // Woven onto the front (+Z) lunar face & fracture contours
    // =========================================================================
    const spiritGroup = new THREE.Group();
    moonGroup.add(spiritGroup);

    function projectToMoonSurface(x, y, offset = 0.14) {
      const zSq = Math.max(0.2, MOON_RADIUS * MOON_RADIUS - x * x - y * y);
      const z = Math.sqrt(zSq);
      const dir = new THREE.Vector3(x, y, z).normalize();
      const disp = lunarDisplacement(dir.x, dir.y, dir.z);
      return dir.multiplyScalar(MOON_RADIUS + disp + offset);
    }

    // 1. Delicate tilted head (faceted low-poly relief)
    const headPos = projectToMoonSurface(-0.18, 1.55, 0.18);
    const girlHead = new THREE.Mesh(new THREE.IcosahedronGeometry(0.66, 1), matSpiritRelief);
    girlHead.position.copy(headPos);
    girlHead.scale.set(0.88, 1.04, 0.45);
    girlHead.rotation.set(-0.15, -0.1, 0.18);
    spiritGroup.add(girlHead);

    // 2. Gentle neck & shoulders
    const neckPos = projectToMoonSurface(-0.1, 0.82, 0.12);
    const girlNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 0.55, 6), matSpiritRelief);
    girlNeck.position.copy(neckPos);
    girlNeck.rotation.z = 0.08;
    spiritGroup.add(girlNeck);

    // 3. Ethereal torso & flowing dress silhouette tapering into lower lunar craters
    const dressPoints = [
      new THREE.Vector2(0.01, -2.5),
      new THREE.Vector2(1.35, -2.2),
      new THREE.Vector2(0.95, -1.1),
      new THREE.Vector2(0.55, 0.0),
      new THREE.Vector2(0.62, 0.65),
      new THREE.Vector2(0.28, 0.85)
    ];
    const dressGeo = new THREE.LatheGeometry(dressPoints, 7);
    const girlDress = new THREE.Mesh(dressGeo, matSpiritRelief);
    const dressCenter = projectToMoonSurface(0.0, -0.45, 0.08);
    girlDress.position.copy(dressCenter);
    girlDress.scale.set(0.85, 0.95, 0.28);
    girlDress.rotation.x = 0.14;
    spiritGroup.add(girlDress);

    // 4. Flowing hair strands & outstretched astral arms sweeping into lunar craters
    function addAstralRibbon(points2D, radius = 0.07, mat = matSpiritVein) {
      const pts3D = points2D.map(([x, y, off]) => projectToMoonSurface(x, y, off ?? 0.12));
      const curve = new THREE.CatmullRomCurve3(pts3D);
      const tubeGeo = new THREE.TubeGeometry(curve, 16, radius, 5, false);
      const mesh = new THREE.Mesh(tubeGeo, mat);
      spiritGroup.add(mesh);
    }

    // Sweeping hair locks flowing left & right into craters
    addAstralRibbon([[-0.35, 2.05, 0.2], [-1.15, 1.85, 0.18], [-1.95, 1.25, 0.14], [-2.55, 0.35, 0.1]], 0.11, matSpiritRelief);
    addAstralRibbon([[-0.25, 2.15, 0.22], [-0.95, 2.2, 0.18], [-1.85, 1.8, 0.14], [-2.6, 1.0, 0.1]], 0.08, matSpiritVein);
    addAstralRibbon([[0.15, 2.0, 0.2], [0.95, 1.75, 0.18], [1.75, 1.1, 0.14], [2.35, 0.2, 0.1]], 0.10, matSpiritRelief);
    addAstralRibbon([[0.05, 2.15, 0.22], [0.85, 2.15, 0.18], [1.65, 1.7, 0.14], [2.4, 0.9, 0.1]], 0.07, matSpiritVein);

    // Gentle outstretched spiritual arms
    addAstralRibbon([[-0.45, 0.45, 0.15], [-1.15, 0.15, 0.16], [-1.85, 0.42, 0.15], [-2.25, 0.72, 0.12]], 0.09, matSpiritRelief);
    addAstralRibbon([[0.45, 0.45, 0.15], [1.15, 0.15, 0.16], [1.85, 0.42, 0.15], [2.25, 0.72, 0.12]], 0.09, matSpiritRelief);

    // Flowing astral dress trails
    addAstralRibbon([[-0.5, -1.2, 0.12], [-1.1, -2.0, 0.11], [-1.55, -2.75, 0.08]], 0.065, matSpiritVein);
    addAstralRibbon([[0.5, -1.2, 0.12], [1.1, -2.0, 0.11], [1.55, -2.75, 0.08]], 0.065, matSpiritVein);
    addAstralRibbon([[0.0, -1.4, 0.12], [0.1, -2.4, 0.11], [-0.15, -3.1, 0.08]], 0.06, matSpiritVein);

    // =========================================================================
    // 5. DETACHED FLOATING MOON FRAGMENT (Below platform & to the left)
    // =========================================================================
    const fragmentGroup = new THREE.Group();
    fragmentGroup.position.set(-25, -8.5, 11);
    scene.add(fragmentGroup);

    function createFloatingFragment() {
      const geo = new THREE.DodecahedronGeometry(3.1, 2);
      const nonIdx = geo.toNonIndexed();
      const pos = nonIdx.attributes.position;
      const v = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i);
        const n = v.clone().normalize();
        const disp = fbm3(n.x * 2.8, n.y * 2.8, n.z * 2.8) * 0.65;
        // Flatten & jag the underside for a fractured chunk look
        if (v.y < -0.5) v.y *= 0.65;
        v.addScaledVector(n, disp);
        pos.setXYZ(i, v.x, v.y, v.z);
      }
      nonIdx.computeVertexNormals();
      const chunkMesh = new THREE.Mesh(nonIdx, matMoonOuter);
      chunkMesh.castShadow = true;
      chunkMesh.receiveShadow = true;
      fragmentGroup.add(chunkMesh);

      // Glowing fractured underside crystal vein
      const underGlow = new THREE.Mesh(new THREE.OctahedronGeometry(2.15, 1), matMoonInner);
      underGlow.position.set(0, -0.55, 0);
      underGlow.scale.set(1.1, 0.55, 1.0);
      fragmentGroup.add(underGlow);

      geo.dispose();
    }
    createFloatingFragment();

    // Rising cyan lunar dust particles connecting fragment to the main moon (InstancedMesh)
    const DUST_COUNT = 95;
    const dustGeo = new THREE.OctahedronGeometry(0.14, 0);
    const dustMat = new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.85 });
    const dustInstanced = new THREE.InstancedMesh(dustGeo, dustMat, DUST_COUNT);
    const dustData = [];
    for (let i = 0; i < DUST_COUNT; i++) {
      dustData.push({
        t: Math.random(),
        speed: 0.055 + Math.random() * 0.06,
        offsetX: (Math.random() - 0.5) * 3.8,
        offsetZ: (Math.random() - 0.5) * 3.8,
        scale: 0.45 + Math.random() * 1.1,
        phase: Math.random() * Math.PI * 2
      });
    }
    scene.add(dustInstanced);

    // =========================================================================
    // 6. MASSIVE ANCIENT SANCTUARY PLATFORM & INSTANCED PAVED TILES
    // =========================================================================
    const PLATFORM_RADIUS = 34;
    const platformGroup = new THREE.Group();
    scene.add(platformGroup);

    // Main stepped circular/octagonal stone foundation
    const mainSlab = new THREE.Mesh(new THREE.CylinderGeometry(PLATFORM_RADIUS, PLATFORM_RADIUS + 1.4, 2.2, 24), matStoneDark);
    mainSlab.position.y = -1.1;
    mainSlab.receiveShadow = true;
    platformGroup.add(mainSlab);

    // Carved under-structure descending into the void
    const underTier1 = new THREE.Mesh(new THREE.CylinderGeometry(PLATFORM_RADIUS - 3.5, PLATFORM_RADIUS - 7.5, 4.5, 16), matStoneRuin);
    underTier1.position.y = -4.4;
    platformGroup.add(underTier1);

    const underTier2 = new THREE.Mesh(new THREE.CylinderGeometry(PLATFORM_RADIUS - 10, 8.5, 7.5, 12), matStoneDark);
    underTier2.position.y = -10.2;
    platformGroup.add(underTier2);

    // Central raised lunar dais beneath the floating moon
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

    // Glowing arcane ring inlaid on the central dais
    const daisRing = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.12, 6, 24), matSpiritVein);
    daisRing.rotation.x = Math.PI / 2;
    daisRing.position.y = 1.32;
    platformGroup.add(daisRing);

    // Hundreds of individual beveled paved stone tiles via InstancedMesh (DX12 batching)
    function createInstancedPavedTiles() {
      // Custom beveled tile geometry (low-poly chamfered slab)
      const tileGeo = new THREE.CylinderGeometry(1.15, 1.24, 0.28, 4);
      tileGeo.rotateY(Math.PI / 4);

      const tileTransforms = [];
      const dummy = new THREE.Object3D();

      // Concentric rings of paved tiles from radius 9.8 to 32.8
      for (let r = 10.2; r <= 32.8; r += 2.15) {
        const circumference = 2 * Math.PI * r;
        const count = Math.floor(circumference / 2.25);
        for (let i = 0; i < count; i++) {
          // Leave subtle weathered gaps on outer rim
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
        const sx = 0.88 + hash3(t.x, t.z, 5) * 0.22;
        const sz = 0.88 + hash3(t.x, t.z, 6) * 0.22;
        dummy.scale.set(sx, 1, sz);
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
    // 7. HIGHLY DETAILED GREEK/ROMAN PILLARS (Custom Procedural Fluted Geometry)
    // =========================================================================
    // Procedural 16-flute concave column shaft with classical entasis taper
    function createFlutedShaftGeometry(radiusBottom, radiusTop, height, flutes = 16, heightSegs = 6) {
      const radialSegs = flutes * 3; // 3 segments per flute for crisp concave low-poly ridges
      const positions = [];
      const indices = [];

      for (let yIdx = 0; yIdx <= heightSegs; yIdx++) {
        const v = yIdx / heightSegs;
        const y = v * height;
        // Subtle classical entasis curve
        const entasis = Math.sin(v * Math.PI) * 0.04;
        const baseR = THREE.MathUtils.lerp(radiusBottom, radiusTop, v) + entasis;

        for (let rIdx = 0; rIdx <= radialSegs; rIdx++) {
          const u = rIdx / radialSegs;
          const theta = u * Math.PI * 2;
          // 16 concave flutes carved into the shaft
          const flutePhase = (rIdx % 3);
          const fluteIndent = (flutePhase === 1) ? -0.095 : (flutePhase === 2 ? -0.095 : 0.015);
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
          indices.push(a, d, b);
          indices.push(b, d, c);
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

    // Multi-tiered Attic Base (Torus-Scotia-Torus)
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

    // Sculpted Corinthian / Ionic Capital with angular acanthus facets & abacus
    function createCapitalGroup() {
      const cap = new THREE.Group();
      // Necking ring (astragal)
      const neck = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.1, 6, 16), matStonePillar);
      neck.rotation.x = Math.PI / 2;
      cap.add(neck);

      // Bell core (kalathos)
      const bell = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 0.92, 1.15, 12), matStonePillar);
      bell.position.y = 0.6;
      bell.castShadow = true;
      cap.add(bell);

      // 8 sculpted angular acanthus leaf facets encircling the bell
      const leafGeo = new THREE.ConeGeometry(0.32, 0.95, 4);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const leaf = new THREE.Mesh(leafGeo, matStonePillar);
        leaf.position.set(Math.cos(a) * 1.05, 0.55, Math.sin(a) * 1.05);
        leaf.rotation.y = -a;
        leaf.rotation.z = -0.32;
        cap.add(leaf);
      }

      // 4 Corner Volutes (Ionic/Corinthian scrolls)
      const voluteGeo = new THREE.TorusGeometry(0.28, 0.11, 5, 8);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const vol = new THREE.Mesh(voluteGeo, matStonePillar);
        vol.position.set(Math.cos(a) * 1.38, 1.18, Math.sin(a) * 1.38);
        vol.rotation.y = -a + Math.PI / 2;
        cap.add(vol);
      }

      // Stepped Abacus slab on top
      const abacus = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.34, 2.85), matStonePillar);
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

    const pillarPositions = [];
    // Indices of broken columns for authentic ruined colonnade variety
    const brokenSet = new Set([2, 6, 7, 11, 14]);

    for (let i = 0; i < PILLAR_COUNT; i++) {
      const angle = (i / PILLAR_COUNT) * Math.PI * 2;
      const px = Math.cos(angle) * COLONNADE_RADIUS;
      const pz = Math.sin(angle) * COLONNADE_RADIUS;
      pillarPositions.push({ x: px, z: pz, angle, broken: brokenSet.has(i) });

      const pGroup = new THREE.Group();
      pGroup.position.set(px, 0.15, pz);
      pGroup.rotation.y = -angle;

      // Stepped square plinth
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

      // Attic base
      const base = new THREE.Mesh(atticBaseGeo, matStonePillar);
      base.position.y = 0.97;
      base.castShadow = true;
      base.receiveShadow = true;
      pGroup.add(base);

      if (!brokenSet.has(i)) {
        // Tall intact fluted column + Corinthian capital
        const shaft = new THREE.Mesh(fullShaftGeo, matStonePillar);
        shaft.position.y = 1.98;
        shaft.castShadow = true;
        shaft.receiveShadow = true;
        pGroup.add(shaft);

        const cap = createCapitalGroup();
        cap.position.y = 1.98 + FULL_SHAFT_H;
        pGroup.add(cap);
      } else {
        // Snapped weathered fluted column
        const bShaft = new THREE.Mesh(brokenShaftGeo, matStonePillar);
        bShaft.position.y = 1.98;
        bShaft.castShadow = true;
        bShaft.receiveShadow = true;
        pGroup.add(bShaft);

        // Jagged broken top cap
        const jag = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 0), matStoneRuin);
        jag.position.set(0, 7.3, 0);
        jag.scale.set(1.0, 0.45, 1.0);
        pGroup.add(jag);
      }

      pillarColonnade.add(pGroup);
    }

    // Broken Stone Architrave / Entablature Beams bridging adjacent intact pillars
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

        // Stepped cornice molding on top of architrave
        const cornice = new THREE.Mesh(new THREE.BoxGeometry(dist + 1.5, 0.45, 2.75), matStoneRuin);
        cornice.position.set(midX, 15.65, midZ);
        cornice.rotation.y = beam.rotation.y;
        cornice.castShadow = true;
        pillarColonnade.add(cornice);
      }
    }

    // =========================================================================
    // 8. SURROUNDING ANCIENT RUINS (Fallen Drums, Arches, Obelisks, Rubble)
    // =========================================================================
    const ruinsGroup = new THREE.Group();
    scene.add(ruinsGroup);

    // Fallen fluted column drums resting on the paved tiles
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

    // Outer shattered stairways leading off the platform into the void (4 cardinal axes)
    const stairAngles = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
    for (const a of stairAngles) {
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

    // Crumbling Obelisks & Outer Retaining Wall Segments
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


  const moonCoreLight = new THREE.PointLight(0x67e8f9, 55, 55, 1.4);
  moonCoreLight.position.set(0, 14.5, 0);
  scene.add(moonCoreLight);
  const fragLight = new THREE.PointLight(0x22d3ee, 28, 30, 1.5);
  fragLight.position.set(-25, -8.5, 11);
  scene.add(fragLight);
  const dustDummy = new THREE.Object3D();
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
  return { root: scene, cameraRoot, site: { ...site }, floors: [floor, dais1, dais2], colliders,
    update(dt, t) {
      moonGroup.position.y = 14.5 + Math.sin(t * 0.7) * 0.35;
      moonGroup.rotation.y = Math.sin(t * 0.18) * 0.14; // Gentle sway keeping spiritual face visible
      coreGroup.rotation.y = t * 0.55;
      coreGroup.rotation.x = t * 0.32;
      moonCoreLight.intensity = 50 + Math.sin(t * 2.2) * 10 + fractureAmount * 35;

      const gap = 0.045 + fractureAmount * 2.35;
      for (let i = 0; i < moonQuadrants.length; i++) {
        const q = moonQuadrants[i];
        q.position.copy(q.userData.splitDir).multiplyScalar(gap);
      }

      // 3. Detached Floating Fragment & Rising Lunar Dust
      fragmentGroup.position.y = -8.5 + Math.sin(t * 0.95) * 0.65;
      fragmentGroup.rotation.y = t * 0.22;
      fragmentGroup.rotation.z = Math.sin(t * 0.5) * 0.08;

      for (let i = 0; i < DUST_COUNT; i++) {
        const d = dustData[i];
        d.t = (d.t + dt * d.speed) % 1.0;
        const p = d.t;
        // Curved rising stream from fragment (-25, -8.5, 11) toward moon (0, 14.5, 0)
        const x = THREE.MathUtils.lerp(-25, 0, p) + Math.sin(t * 1.5 + d.phase) * 0.9 + d.offsetX * (1 - p * 0.6);
        const y = THREE.MathUtils.lerp(-8.0, 14.0, p) + Math.sin(p * Math.PI) * 2.5;
        const z = THREE.MathUtils.lerp(11, 0, p) + Math.cos(t * 1.3 + d.phase) * 0.9 + d.offsetZ * (1 - p * 0.6);
        dustDummy.position.set(x, y, z);
        const sc = d.scale * Math.sin(p * Math.PI);
        dustDummy.scale.setScalar(Math.max(0.01, sc));
        dustDummy.rotation.set(t + d.phase, t * 0.8, 0);
        dustDummy.updateMatrix();
        dustInstanced.setMatrixAt(i, dustDummy.matrix);
      }
      dustInstanced.instanceMatrix.needsUpdate = true;
    }
  };
}
