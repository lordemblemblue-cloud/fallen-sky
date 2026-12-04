/* eslint-disable -- owner-supplied generated asset factory */
// Extracted from the owner's Stage 10 review; no studio renderer or DOM controls.
    export function createFloraForgeSpeciesFactory(THREE, document = globalThis.document) {
    const SPECIES_LIST = [
      { id: 0,  name: 'Royal Tulip',          color: '#e11d48', stiffness: 28, damping: 4.2, radius: 0.48 },
      { id: 1,  name: 'Dandelion & Puff',     color: '#facc15', stiffness: 22, damping: 3.4, radius: 0.50 },
      { id: 2,  name: 'Sunburst Sunflower',   color: '#f59e0b', stiffness: 36, damping: 4.8, radius: 0.72 },
      { id: 3,  name: 'English Lavender',     color: '#8b5cf6', stiffness: 24, damping: 3.6, radius: 0.56 },
      { id: 4,  name: 'Royal Iris',           color: '#6366f1', stiffness: 30, damping: 4.4, radius: 0.55 },
      { id: 5,  name: 'Wild Meadow Daisy',    color: '#f8fafc', stiffness: 21, damping: 3.3, radius: 0.52 },
      { id: 6,  name: 'Velvet Rose Bush',     color: '#be123c', stiffness: 42, damping: 5.4, radius: 0.78 },
      { id: 7,  name: 'Woodland Sword Fern',  color: '#16a34a', stiffness: 19, damping: 3.2, radius: 0.85 },
      { id: 8,  name: 'Plantain & Clover',    color: '#4ade80', stiffness: 26, damping: 4.0, radius: 0.54 },
      { id: 9,  name: 'Tall Foxtail Grass',   color: '#d9b978', stiffness: 15, damping: 2.7, radius: 0.62 },
      { id: 10, name: 'Wild Thistle Weed',    color: '#a855f7', stiffness: 34, damping: 4.6, radius: 0.56 },
      { id: 11, name: 'Variegated Hosta',     color: '#86efac', stiffness: 32, damping: 4.5, radius: 0.76 },
      { id: 12, name: 'Blue Hydrangea',       color: '#38bdf8', stiffness: 38, damping: 5.0, radius: 0.82 },
      { id: 13, name: 'Golden Poppy',         color: '#fb923c', stiffness: 18, damping: 3.0, radius: 0.50 },
      { id: 14, name: 'Agave & Stonecrop',    color: '#2dd4bf', stiffness: 58, damping: 6.5, radius: 0.75 },
      { id: 15, name: 'Stone Pavement Tile',  color: '#94a3b8', stiffness: 99, damping: 9.0, radius: 0.75, isPavement: true }
    ];

    function createLeafVenationTexture(baseHex, veinHex, variegated = false) {
      const c = document.createElement('canvas'); c.width = 256; c.height = 256;
      const ctx = c.getContext('2d');
      ctx.fillStyle = baseHex;
      ctx.fillRect(0, 0, 256, 256);

      if (variegated) {
        const g = ctx.createLinearGradient(0, 0, 256, 0);
        g.addColorStop(0.0, baseHex);
        g.addColorStop(0.28, baseHex);
        g.addColorStop(0.36, '#eef7dc');
        g.addColorStop(0.50, '#f9fbe7');
        g.addColorStop(0.64, '#eef7dc');
        g.addColorStop(0.72, baseHex);
        g.addColorStop(1.0, baseHex);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 256, 256);
      }

      ctx.strokeStyle = veinHex;
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(128, 256); ctx.lineTo(128, 0); ctx.stroke();

      ctx.lineWidth = 1.6;
      for (let y = 24; y < 245; y += 22) {
        ctx.beginPath(); ctx.moveTo(128, y); ctx.quadraticCurveTo(64, y - 14, 10, y - 30); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(128, y); ctx.quadraticCurveTo(192, y - 14, 246, y - 30); ctx.stroke();
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    }

    function createPetalGradientTexture(topHex, botHex) {
      const c = document.createElement('canvas'); c.width = 128; c.height = 128;
      const ctx = c.getContext('2d');
      const g = ctx.createLinearGradient(0, 0, 0, 128);
      g.addColorStop(0, topHex);
      g.addColorStop(1, botHex);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 1;
      for (let x = 12; x < 128; x += 12) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(64 + (x - 64) * 0.4, 128); ctx.stroke();
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    }

    function createSunflowerDiscTexture() {
      const c = document.createElement('canvas'); c.width = 256; c.height = 256;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#2d1a0c';
      ctx.fillRect(0, 0, 256, 256);
      const goldenAngle = Math.PI * (3 - Math.sqrt(5));
      for (let i = 0; i < 380; i++) {
        const r = Math.sqrt(i / 380) * 120;
        const theta = i * goldenAngle;
        const x = 128 + Math.cos(theta) * r;
        const y = 128 + Math.sin(theta) * r;
        ctx.fillStyle = i < 90 ? '#5c3a18' : i % 3 === 0 ? '#1b0f06' : '#3d2412';
        ctx.beginPath();
        ctx.arc(x, y, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    }

    function createGraniteSlateTexture() {
      const c = document.createElement('canvas'); c.width = 256; c.height = 256;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#7b8491';
      ctx.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 900; i++) {
        const shade = 92 + Math.floor(Math.random() * 58);
        ctx.fillStyle = `rgba(${shade}, ${shade + 4}, ${shade + 10}, ${0.22 + Math.random() * 0.3})`;
        ctx.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 6, 2 + Math.random() * 5);
      }
      ctx.strokeStyle = 'rgba(22, 28, 36, 0.25)';
      ctx.lineWidth = 2;
      ctx.strokeRect(4, 4, 248, 248);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    }

    const stemMat = new THREE.MeshStandardMaterial({ color: 0x3f7d3a, roughness: 0.72, flatShading: true });
    const darkStemMat = new THREE.MeshStandardMaterial({ color: 0x2a5729, roughness: 0.78, flatShading: true });
    const woodyMat = new THREE.MeshStandardMaterial({ color: 0x5c3c24, roughness: 0.85, flatShading: true });
    const leafMat = new THREE.MeshStandardMaterial({ map: createLeafVenationTexture('#2d7a36', '#5cb85c'), roughness: 0.58, side: THREE.DoubleSide, flatShading: true });
    const blueGreenLeafMat = new THREE.MeshStandardMaterial({ map: createLeafVenationTexture('#2c6e58', '#56a389'), roughness: 0.56, side: THREE.DoubleSide, flatShading: true });
    const fernLeafMat = new THREE.MeshStandardMaterial({ map: createLeafVenationTexture('#228b3b', '#4ade80'), roughness: 0.62, side: THREE.DoubleSide, flatShading: true });
    const silverLeafMat = new THREE.MeshStandardMaterial({ map: createLeafVenationTexture('#5f7d6e', '#94b5a4'), roughness: 0.68, side: THREE.DoubleSide, flatShading: true });
    const hostaLeafMat = new THREE.MeshStandardMaterial({ map: createLeafVenationTexture('#2b6e35', '#d9f99d', true), roughness: 0.45, side: THREE.DoubleSide, flatShading: true });
    const agaveMat = new THREE.MeshStandardMaterial({ color: 0x3b8a7d, roughness: 0.48, flatShading: true });
    const mossMat = new THREE.MeshStandardMaterial({ color: 0x4d7c2b, roughness: 0.92, flatShading: true });

    const tulipPetalMat = new THREE.MeshStandardMaterial({ map: createPetalGradientTexture('#fb7185', '#9f1239'), roughness: 0.38, side: THREE.DoubleSide, flatShading: true });
    const yellowPetalMat = new THREE.MeshStandardMaterial({ map: createPetalGradientTexture('#fef08a', '#eab308'), roughness: 0.45, side: THREE.DoubleSide, flatShading: true });
    const sunflowerPetalMat = new THREE.MeshStandardMaterial({ map: createPetalGradientTexture('#fde047', '#d97706'), roughness: 0.48, side: THREE.DoubleSide, flatShading: true });
    const sunflowerDiscMat = new THREE.MeshStandardMaterial({ map: createSunflowerDiscTexture(), roughness: 0.88, flatShading: true });
    const lavenderMat = new THREE.MeshStandardMaterial({ color: 0x8b5cf6, roughness: 0.65, flatShading: true });
    const irisUpperMat = new THREE.MeshStandardMaterial({ map: createPetalGradientTexture('#818cf8', '#4338ca'), roughness: 0.42, side: THREE.DoubleSide, flatShading: true });
    const irisFallMat = new THREE.MeshStandardMaterial({ map: createPetalGradientTexture('#4f46e5', '#facc15'), roughness: 0.45, side: THREE.DoubleSide, flatShading: true });
    const whitePetalMat = new THREE.MeshStandardMaterial({ map: createPetalGradientTexture('#ffffff', '#e2e8f0'), roughness: 0.42, side: THREE.DoubleSide, flatShading: true });
    const rosePetalMat = new THREE.MeshStandardMaterial({ map: createPetalGradientTexture('#f43f5e', '#881337'), roughness: 0.36, side: THREE.DoubleSide, flatShading: true });
    const plumeMat = new THREE.MeshStandardMaterial({ color: 0xd9c28c, roughness: 0.92, flatShading: true });
    const thistlePurpleMat = new THREE.MeshStandardMaterial({ color: 0xa855f7, roughness: 0.68, flatShading: true });
    const lilacMat = new THREE.MeshStandardMaterial({ color: 0xc4b5fd, roughness: 0.48, side: THREE.DoubleSide, flatShading: true });
    const hydrangeaBlueMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.55, flatShading: true });
    const hydrangeaPeriwinkleMat = new THREE.MeshStandardMaterial({ color: 0x818cf8, roughness: 0.55, flatShading: true });
    const poppyMat = new THREE.MeshStandardMaterial({ map: createPetalGradientTexture('#fb923c', '#dc2626'), roughness: 0.38, side: THREE.DoubleSide, flatShading: true });
    const stamenGoldMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5, flatShading: true });
    const darkCenterMat = new THREE.MeshStandardMaterial({ color: 0x26160c, roughness: 0.9, flatShading: true });
    const puffMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.78, roughness: 0.95, flatShading: true });
    const stoneTileMat = new THREE.MeshStandardMaterial({ map: createGraniteSlateTexture(), roughness: 0.84, metalness: 0.06, flatShading: true });

    // Custom Curved Botanical Leaf & Petal Geometries
    function makeLanceLeafGeo(w, h, arch) {
      const g = new THREE.PlaneGeometry(w, h, 2, 5);
      g.translate(0, h / 2, 0);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i);
        const t = Math.max(0, Math.min(1, y / h));
        const widthFactor = Math.sin(t * Math.PI) * (1 - t * 0.25);
        p.setX(i, p.getX(i) * Math.max(0.06, widthFactor));
        p.setZ(i, Math.sin(t * Math.PI * 0.85) * arch + Math.abs(p.getX(i)) * 0.18);
      }
      g.computeVertexNormals();
      return g;
    }

    function makeCuppedPetalGeo(w, h, cup) {
      const g = new THREE.PlaneGeometry(w, h, 3, 4);
      g.translate(0, h / 2, 0);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        const y = p.getY(i);
        const t = Math.max(0, Math.min(1, y / h));
        const wf = Math.sin(Math.pow(t, 0.72) * Math.PI);
        p.setX(i, x * Math.max(0.14, wf));
        const nx = (x / (w * 0.5));
        p.setZ(i, Math.sin(t * Math.PI) * cup - nx * nx * cup * 0.55);
      }
      g.computeVertexNormals();
      return g;
    }

    function makeHeartLeafGeo(w, h) {
      const g = new THREE.PlaneGeometry(w, h, 3, 4);
      g.translate(0, h / 2, 0);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        const y = p.getY(i);
        const t = Math.max(0, Math.min(1, y / h));
        const sinVal = Math.max(0, Math.sin(t * Math.PI));
        const wf = Math.pow(sinVal, 0.65) * (1.15 - t * 0.45);
        p.setX(i, x * Math.max(0.08, wf));
        p.setZ(i, sinVal * 0.12 - Math.abs(x) * 0.22);
      }
      g.computeVertexNormals();
      return g;
    }

    const GEO_LANCE = makeLanceLeafGeo(0.20, 0.72, 0.16);
    const GEO_PETAL_CUP = makeCuppedPetalGeo(0.24, 0.38, 0.09);
    const GEO_HEART_LEAF = makeHeartLeafGeo(0.46, 0.56);
    const GEO_SMALL_PETAL = makeCuppedPetalGeo(0.09, 0.24, 0.02);

    // =========================================================================
    // 5. PROCEDURAL 15-SPECIES BOTANICAL BUILDER (MULTI-PART, WIND & TOUCH READY)
    // =========================================================================
    function buildPlantSpecies(speciesId) {
      const meta = SPECIES_LIST[speciesId] || SPECIES_LIST[0];
      const root = new THREE.Group();
      const upperPivot = new THREE.Group();
      root.add(upperPivot);
      const flutterParts = [];

      const addMesh = (parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, flutter = false) => {
        const m = new THREE.Mesh(geo, mat);
        m.position.set(x, y, z);
        m.rotation.set(rx, ry, rz);
        m.scale.set(sx, sy, sz);
        m.castShadow = true;
        m.receiveShadow = true;
        parent.add(m);
        if (flutter) flutterParts.push(m);
        return m;
      };

      switch (speciesId) {
        case 0: { // Royal Tulip
          upperPivot.position.y = 0.22;
          for (let i = 0; i < 4; i++) {
            const a = (i / 4) * Math.PI * 2 + 0.3;
            addMesh(root, GEO_LANCE, blueGreenLeafMat, 0, 0.02, 0, 0.32, a, 0, 1.0, 0.95, 1.0, true);
          }
          addMesh(upperPivot, new THREE.CylinderGeometry(0.018, 0.026, 0.72, 6), stemMat, 0, 0.36, 0);
          const head = new THREE.Group(); head.position.y = 0.70; upperPivot.add(head);
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2;
            const tilt = i % 2 === 0 ? 0.22 : 0.34;
            addMesh(head, GEO_PETAL_CUP, tulipPetalMat, Math.sin(a) * 0.04, 0, Math.cos(a) * 0.04, tilt, a, 0, 0.9, 0.95, 0.9, true);
          }
          addMesh(head, new THREE.SphereGeometry(0.045, 6, 6), stamenGoldMat, 0, 0.14, 0);
          break;
        }

        case 1: { // Dandelion & Seed Puff
          upperPivot.position.y = 0.12;
          for (let i = 0; i < 7; i++) {
            const a = (i / 7) * Math.PI * 2;
            addMesh(root, GEO_LANCE, leafMat, 0, 0.02, 0, 1.05, a, 0, 0.9, 0.65, 1.0, true);
          }
          const st1 = new THREE.Group(); st1.position.set(-0.08, 0, 0.04); st1.rotation.z = 0.12; upperPivot.add(st1);
          addMesh(st1, new THREE.CylinderGeometry(0.013, 0.018, 0.52, 6), stemMat, 0, 0.26, 0);
          for (let i = 0; i < 12; i++) {
            const a = (i / 12) * Math.PI * 2;
            addMesh(st1, GEO_SMALL_PETAL, yellowPetalMat, 0, 0.52, 0, 0.85 + (i % 2) * 0.25, a, 0, 0.8, 0.7, 0.8, true);
          }
          addMesh(st1, new THREE.SphereGeometry(0.055, 6, 5), stamenGoldMat, 0, 0.53, 0);

          const st2 = new THREE.Group(); st2.position.set(0.10, 0, -0.05); st2.rotation.z = -0.14; upperPivot.add(st2);
          addMesh(st2, new THREE.CylinderGeometry(0.012, 0.016, 0.64, 6), stemMat, 0, 0.32, 0);
          addMesh(st2, new THREE.IcosahedronGeometry(0.14, 1), puffMat, 0, 0.66, 0, 0, 0, 0, 1, 1, 1, true);
          addMesh(st2, new THREE.SphereGeometry(0.035, 6, 5), darkCenterMat, 0, 0.66, 0);
          break;
        }

        case 2: { // Sunburst Sunflower
          upperPivot.position.y = 0.35;
          addMesh(root, new THREE.CylinderGeometry(0.038, 0.052, 0.42, 7), stemMat, 0, 0.21, 0);
          addMesh(upperPivot, new THREE.CylinderGeometry(0.028, 0.038, 1.12, 7), stemMat, 0, 0.56, 0);
          for (let i = 0; i < 4; i++) {
            const a = i * 1.65;
            addMesh(upperPivot, GEO_HEART_LEAF, leafMat, 0, 0.15 + i * 0.22, 0, 0.88, a, 0, 0.85, 0.85, 0.85, true);
          }
          const head = new THREE.Group(); head.position.set(0, 1.12, 0.04); head.rotation.x = 0.32; upperPivot.add(head);
          addMesh(head, new THREE.CylinderGeometry(0.22, 0.19, 0.07, 14), sunflowerDiscMat, 0, 0, 0, Math.PI / 2, 0, 0);
          for (let i = 0; i < 16; i++) {
            const a = (i / 16) * Math.PI * 2;
            const p = addMesh(head, GEO_SMALL_PETAL, sunflowerPetalMat, Math.cos(a) * 0.18, Math.sin(a) * 0.18, 0.01, 0, 0, a - Math.PI / 2, 1.35, 1.25, 1.0, true);
            p.rotation.x = 0.18;
          }
          break;
        }

        case 3: { // English Lavender
          upperPivot.position.y = 0.14;
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2;
            addMesh(root, GEO_LANCE, silverLeafMat, 0, 0.03, 0, 0.65, a, 0, 0.55, 0.55, 0.55, true);
          }
          for (let s = 0; s < 7; s++) {
            const a = (s / 7) * Math.PI * 2;
            const r = s === 0 ? 0 : 0.09;
            const spike = new THREE.Group();
            spike.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
            spike.rotation.set(Math.sin(a) * 0.22, 0, -Math.cos(a) * 0.22);
            upperPivot.add(spike);
            const h = 0.58 + (s % 3) * 0.12;
            addMesh(spike, new THREE.CylinderGeometry(0.01, 0.014, h, 5), darkStemMat, 0, h / 2, 0);
            for (let k = 0; k < 5; k++) {
              addMesh(spike, new THREE.DodecahedronGeometry(0.048 - k * 0.005, 0), lavenderMat, 0, h - 0.02 - k * 0.065, 0, 0, k, 0, 1, 1.15, 1, k === 0);
            }
          }
          break;
        }

        case 4: { // Royal Iris
          upperPivot.position.y = 0.20;
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2;
            addMesh(root, GEO_LANCE, blueGreenLeafMat, 0, 0.02, 0, 0.24, a, 0, 0.85, 1.05, 0.85, true);
          }
          addMesh(upperPivot, new THREE.CylinderGeometry(0.018, 0.024, 0.80, 6), stemMat, 0, 0.40, 0);
          const head = new THREE.Group(); head.position.y = 0.80; upperPivot.add(head);
          for (let i = 0; i < 3; i++) {
            const a = (i / 3) * Math.PI * 2;
            addMesh(head, GEO_PETAL_CUP, irisUpperMat, 0, 0.02, 0, 0.28, a, 0, 0.85, 0.88, 0.85, true);
            addMesh(head, GEO_PETAL_CUP, irisFallMat, 0, 0.0, 0, 1.28, a + Math.PI / 3, 0, 0.92, 0.85, 0.92, true);
          }
          break;
        }

        case 5: { // Wild Meadow Daisy
          upperPivot.position.y = 0.14;
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2;
            addMesh(root, GEO_LANCE, leafMat, 0, 0.02, 0, 0.92, a, 0, 0.72, 0.62, 0.72, true);
          }
          for (let s = 0; s < 4; s++) {
            const a = (s / 4) * Math.PI * 2 + 0.4;
            const st = new THREE.Group();
            st.position.set(Math.cos(a) * 0.08, 0, Math.sin(a) * 0.08);
            st.rotation.set(Math.sin(a) * 0.18, 0, -Math.cos(a) * 0.18);
            upperPivot.add(st);
            const h = 0.46 + (s % 2) * 0.14;
            addMesh(st, new THREE.CylinderGeometry(0.011, 0.015, h, 5), stemMat, 0, h / 2, 0);
            const fl = new THREE.Group(); fl.position.y = h; fl.rotation.x = 0.2; st.add(fl);
            addMesh(fl, new THREE.CylinderGeometry(0.075, 0.065, 0.04, 8), stamenGoldMat, 0, 0, 0);
            for (let p = 0; p < 10; p++) {
              const pa = (p / 10) * Math.PI * 2;
              addMesh(fl, GEO_SMALL_PETAL, whitePetalMat, 0, 0.01, 0, 1.42, pa, 0, 0.78, 0.82, 0.78, p % 3 === 0);
            }
          }
          break;
        }

        case 6: { // Velvet Rose Bush
          upperPivot.position.y = 0.18;
          for (let b = 0; b < 4; b++) {
            const a = (b / 4) * Math.PI * 2 + 0.25;
            const cane = new THREE.Group();
            cane.rotation.set(Math.sin(a) * 0.28, a, -Math.cos(a) * 0.28);
            upperPivot.add(cane);
            const h = 0.62 + (b % 2) * 0.18;
            addMesh(cane, new THREE.CylinderGeometry(0.018, 0.028, h, 6), woodyMat, 0, h / 2, 0);
            addMesh(cane, GEO_HEART_LEAF, leafMat, 0, h * 0.45, 0, 0.9, 1.2, 0, 0.62, 0.62, 0.62, true);
            addMesh(cane, GEO_HEART_LEAF, leafMat, 0, h * 0.70, 0, 0.85, -1.3, 0, 0.56, 0.56, 0.56, true);
            const rose = new THREE.Group(); rose.position.y = h; cane.add(rose);
            for (let p = 0; p < 7; p++) {
              const pa = p * 2.1;
              const ring = p < 3 ? 0.35 : 0.75;
              addMesh(rose, GEO_PETAL_CUP, rosePetalMat, 0, 0, 0, ring, pa, 0, 0.65, 0.55, 0.65, p === 0);
            }
          }
          break;
        }

        case 7: { // Woodland Sword Fern
          upperPivot.position.y = 0.08;
          for (let f = 0; f < 10; f++) {
            const a = (f / 10) * Math.PI * 2;
            const frond = new THREE.Group();
            frond.rotation.set(0.45 + (f % 2) * 0.28, a, 0);
            upperPivot.add(frond);
            addMesh(frond, new THREE.CylinderGeometry(0.008, 0.018, 0.95, 5), darkStemMat, 0, 0.47, 0);
            for (let k = 0; k < 6; k++) {
              const t = (k + 1) / 7;
              const sz = Math.sin(t * Math.PI) * 0.48 + 0.14;
              addMesh(frond, GEO_LANCE, fernLeafMat, 0.01, t * 0.9, 0, 0.15, Math.PI / 2, 0.95, sz * 0.7, sz, sz, k === 4);
              addMesh(frond, GEO_LANCE, fernLeafMat, -0.01, t * 0.9, 0, 0.15, -Math.PI / 2, -0.95, sz * 0.7, sz, sz, false);
            }
          }
          break;
        }

        case 8: { // Broadleaf Plantain & Clover Weed
          upperPivot.position.y = 0.08;
          for (let i = 0; i < 7; i++) {
            const a = (i / 7) * Math.PI * 2;
            addMesh(root, GEO_HEART_LEAF, leafMat, 0, 0.03, 0, 1.15, a, 0, 0.82, 0.86, 0.82, true);
          }
          for (let s = 0; s < 3; s++) {
            const a = (s / 3) * Math.PI * 2;
            const st = new THREE.Group();
            st.position.set(Math.cos(a) * 0.08, 0, Math.sin(a) * 0.08);
            st.rotation.set(Math.sin(a) * 0.16, 0, -Math.cos(a) * 0.16);
            upperPivot.add(st);
            addMesh(st, new THREE.CylinderGeometry(0.01, 0.014, 0.56, 5), darkStemMat, 0, 0.28, 0);
            addMesh(st, new THREE.CylinderGeometry(0.022, 0.028, 0.22, 6), mossMat, 0, 0.54, 0, 0, 0, 0, 1, 1, 1, true);
          }
          break;
        }

        case 9: { // Tall Foxtail & Reed Grass
          upperPivot.position.y = 0.16;
          for (let i = 0; i < 12; i++) {
            const a = (i / 12) * Math.PI * 2 + (i % 2) * 0.2;
            addMesh(upperPivot, GEO_LANCE, leafMat, Math.cos(a) * 0.06, -0.14, Math.sin(a) * 0.06, 0.25 + (i % 3) * 0.15, a, 0, 0.45, 1.1 + (i % 3) * 0.22, 0.45, i % 2 === 0);
          }
          for (let r = 0; r < 4; r++) {
            const a = (r / 4) * Math.PI * 2 + 0.5;
            const reed = new THREE.Group();
            reed.rotation.set(Math.sin(a) * 0.18, a, -Math.cos(a) * 0.18);
            upperPivot.add(reed);
            const h = 0.92 + (r % 2) * 0.22;
            addMesh(reed, new THREE.CylinderGeometry(0.01, 0.016, h, 5), stemMat, 0, h / 2, 0);
            addMesh(reed, new THREE.CylinderGeometry(0.028, 0.048, 0.34, 7), plumeMat, 0, h + 0.12, 0, 0.15, 0, 0, 1, 1, 1, true);
          }
          break;
        }

        case 10: { // Wild Thistle Weed
          upperPivot.position.y = 0.22;
          addMesh(root, new THREE.CylinderGeometry(0.026, 0.036, 0.30, 6), darkStemMat, 0, 0.15, 0);
          addMesh(upperPivot, new THREE.CylinderGeometry(0.018, 0.026, 0.72, 6), darkStemMat, 0, 0.36, 0);
          for (let i = 0; i < 6; i++) {
            const a = i * 1.15;
            addMesh(upperPivot, GEO_LANCE, silverLeafMat, 0, i * 0.11, 0, 0.85, a, 0, 0.72, 0.55, 0.72, true);
          }
          [[0, 0.72, 0, 1.0], [0.18, 0.54, 0.10, 0.75]].forEach(([bx, by, bz, sc]) => {
            const th = new THREE.Group(); th.position.set(bx, by, bz); th.scale.setScalar(sc); upperPivot.add(th);
            addMesh(th, new THREE.DodecahedronGeometry(0.09, 0), darkStemMat, 0, 0, 0);
            addMesh(th, new THREE.ConeGeometry(0.11, 0.16, 8), thistlePurpleMat, 0, 0.11, 0, Math.PI, 0, 0, 1, 1, 1, true);
          });
          break;
        }

        case 11: { // Variegated Hosta
          upperPivot.position.y = 0.10;
          for (let i = 0; i < 11; i++) {
            const a = (i / 11) * Math.PI * 2;
            const ring = i < 5 ? 0.58 : 0.98;
            addMesh(upperPivot, GEO_HEART_LEAF, hostaLeafMat, 0, -0.05, 0, ring, a, 0, 0.95, 1.05, 0.95, i % 2 === 0);
          }
          for (let s = 0; s < 2; s++) {
            const scape = new THREE.Group(); scape.position.set(s === 0 ? -0.08 : 0.09, 0, 0); scape.rotation.z = s === 0 ? 0.12 : -0.14; upperPivot.add(scape);
            addMesh(scape, new THREE.CylinderGeometry(0.011, 0.016, 0.88, 5), stemMat, 0, 0.44, 0);
            for (let b = 0; b < 4; b++) {
              addMesh(scape, new THREE.ConeGeometry(0.045, 0.11, 6), lilacMat, 0.05, 0.62 + b * 0.09, 0, 0, 0, -1.1, 1, 1, 1, b === 3);
            }
          }
          break;
        }

        case 12: { // Blue Hydrangea Shrub
          upperPivot.position.y = 0.18;
          for (let b = 0; b < 4; b++) {
            const a = (b / 4) * Math.PI * 2 + 0.35;
            const br = new THREE.Group();
            br.rotation.set(Math.sin(a) * 0.32, a, -Math.cos(a) * 0.32);
            upperPivot.add(br);
            const h = 0.56 + (b % 2) * 0.14;
            addMesh(br, new THREE.CylinderGeometry(0.02, 0.03, h, 6), woodyMat, 0, h / 2, 0);
            addMesh(br, GEO_HEART_LEAF, leafMat, 0, h * 0.52, 0, 0.95, 1.0, 0, 0.78, 0.78, 0.78, true);
            const mop = new THREE.Group(); mop.position.y = h; br.add(mop);
            for (let f = 0; f < 10; f++) {
              const fa = f * 2.399;
              const fy = ((f / 9) - 0.5) * 0.22;
              const fr = Math.sqrt(Math.max(0.01, 0.022 - fy * fy));
              addMesh(mop, new THREE.OctahedronGeometry(0.068, 0), f % 2 === 0 ? hydrangeaBlueMat : hydrangeaPeriwinkleMat, Math.cos(fa) * fr, fy, Math.sin(fa) * fr, f, fa, 0, 1, 0.65, 1, f === 0);
            }
          }
          break;
        }

        case 13: { // Golden Poppy
          upperPivot.position.y = 0.14;
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2;
            addMesh(root, GEO_LANCE, blueGreenLeafMat, 0, 0.02, 0, 0.85, a, 0, 0.62, 0.58, 0.62, true);
          }
          for (let s = 0; s < 3; s++) {
            const a = (s / 3) * Math.PI * 2;
            const st = new THREE.Group();
            st.position.set(Math.cos(a) * 0.07, 0, Math.sin(a) * 0.07);
            st.rotation.set(Math.sin(a) * 0.20, a, -Math.cos(a) * 0.20);
            upperPivot.add(st);
            const h = 0.54 + s * 0.08;
            addMesh(st, new THREE.CylinderGeometry(0.01, 0.014, h, 5), stemMat, 0, h / 2, 0);
            const fl = new THREE.Group(); fl.position.y = h; st.add(fl);
            for (let p = 0; p < 4; p++) {
              addMesh(fl, GEO_PETAL_CUP, poppyMat, 0, 0, 0, 0.72, (p / 4) * Math.PI * 2, 0, 0.92, 0.82, 0.92, p === 0);
            }
            addMesh(fl, new THREE.SphereGeometry(0.045, 6, 5), darkCenterMat, 0, 0.05, 0);
          }
          break;
        }

        case 14:
        default: { // Ornamental Agave & Moss Stonecrop
          upperPivot.position.y = 0.06;
          for (let m = 0; m < 5; m++) {
            const a = (m / 5) * Math.PI * 2;
            addMesh(root, new THREE.DodecahedronGeometry(0.18, 0), mossMat, Math.cos(a) * 0.26, 0.07, Math.sin(a) * 0.26, 0, a, 0, 1.1, 0.52, 1.1);
            addMesh(root, new THREE.OctahedronGeometry(0.032, 0), stamenGoldMat, Math.cos(a) * 0.28, 0.16, Math.sin(a) * 0.28);
          }
          for (let i = 0; i < 14; i++) {
            const ring = i < 6 ? 0.35 : 0.82;
            const a = i * 2.399;
            const blade = new THREE.ConeGeometry(0.095, i < 6 ? 0.58 : 0.72, 4);
            blade.translate(0, i < 6 ? 0.29 : 0.36, 0);
            addMesh(upperPivot, blade, agaveMat, 0, 0.02, 0, ring, a, 0, 1.0, 1.0, 0.32, i < 4);
          }
          break;
        }
      }

      return {
        root,
        upperPivot,
        flutterParts,
        speciesId,
        stiffness: meta.stiffness,
        damping: meta.damping,
        radius: meta.radius,
        bendX: 0,
        bendZ: 0,
        velX: 0,
        velZ: 0,
        rustle: 0,
        seedCooldown: 0,
        baseScale: 1.0,
        isDandelion: speciesId === 1
      };
    }


return { buildPlantSpecies, SPECIES_LIST };
}
