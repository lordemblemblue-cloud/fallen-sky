// Adapted from the owner's territory_gated_towns_master_carpentry_bespoke_interiors.html.
// Keep the town geometry and bespoke interiors; the standalone demo HUD, renderer, and camera
// are intentionally absent so these roots render inside the active owner atlas.
export function buildTerritoryGatedTowns(THREE, options = {}) {
  const document = options.document ?? globalThis.document;
  if (!document?.createElement) throw new Error("Town textures require a canvas-capable document.");
  const groundSizes = {
    winter: options.groundSizes?.winter ?? [115, 100],
    desert: options.groundSizes?.desert ?? [110, 95],
    forest: options.groundSizes?.forest ?? [140, 140],
  };
    const HOUSE_THEMES = [
      {
        id: 0,
        name: "#1 Hearthkeeper's Residence",
        stain: 'Honey Oak',
        floorColors: ['#8c5b32', '#4a2a12', 'rgba(30,15,5,0.62)'],
        rug: 0x8b2626,
        upholstery: 0x334155,
        duvet: 0x991b1b,
        accent: 0xd97706,
        wallTint: 0xefe6d8,
        mirrorX: false
      },
      {
        id: 1,
        name: "#2 Master Carpenter's Home",
        stain: 'Dark Walnut',
        floorColors: ['#4d3020', '#231209', 'rgba(15,7,2,0.68)'],
        rug: 0x164e63,
        upholstery: 0x1e3a5f,
        duvet: 0x0f766e,
        accent: 0x38bdf8,
        wallTint: 0xe6e0d5,
        mirrorX: true
      },
      {
        id: 2,
        name: '#3 Culinary & Banquet House',
        stain: 'Golden Maple',
        floorColors: ['#b9854a', '#73481e', 'rgba(48,26,8,0.55)'],
        rug: 0x9a3412,
        upholstery: 0x78350f,
        duvet: 0xc2410c,
        accent: 0xf59e0b,
        wallTint: 0xf4ead8,
        mirrorX: false
      },
      {
        id: 3,
        name: "#4 Weaver's Tapestry Villa",
        stain: 'Warm Cherry',
        floorColors: ['#7a3b26', '#3d170b', 'rgba(25,8,3,0.65)'],
        rug: 0x065f46,
        upholstery: 0x14532d,
        duvet: 0x047857,
        accent: 0xeab308,
        wallTint: 0xeee7da,
        mirrorX: true
      },
      {
        id: 4,
        name: "#5 Scholar's Library Manor",
        stain: 'Smoked Cedar',
        floorColors: ['#5f4434', '#2c1c12', 'rgba(18,10,5,0.65)'],
        rug: 0x581c3a,
        upholstery: 0x451a03,
        duvet: 0x1e3a8a,
        accent: 0xca8a04,
        wallTint: 0xe5dfd3,
        mirrorX: false
      },
      {
        id: 5,
        name: '#6 Botanist & Apothecary Suite',
        stain: 'Bleached Ash',
        floorColors: ['#b8a58b', '#7b6850', 'rgba(52,42,30,0.52)'],
        rug: 0x115e59,
        upholstery: 0x3f6212,
        duvet: 0x0d9488,
        accent: 0x2dd4bf,
        wallTint: 0xebf0e6,
        mirrorX: true
      }
    ];
    function createLogBarkTexture() {
      const c = document.createElement('canvas'); c.width = 256; c.height = 256;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#734a2d'; ctx.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 110; i++) {
        const y = Math.random() * 256;
        ctx.strokeStyle = `rgba(${38 + Math.random() * 35}, ${20 + Math.random() * 18}, ${8 + Math.random() * 10}, ${0.2 + Math.random() * 0.25})`;
        ctx.lineWidth = 1 + Math.random() * 2;
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y + (Math.random() - 0.5) * 6); ctx.stroke();
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    }

    function createSandBrickTexture() {
      const c = document.createElement('canvas'); c.width = 256; c.height = 256;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#9c7852'; ctx.fillRect(0, 0, 256, 256);
      const rows = 8, cols = 4, rh = 256 / rows, cw = 256 / cols;
      const pal = [[210, 170, 120], [198, 154, 104], [186, 136, 90], [218, 180, 132], [190, 128, 88]];
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * (cw * 0.5);
        for (let col = -1; col <= cols; col++) {
          const x = col * cw + off, y = r * rh;
          const p = pal[(r * 3 + col + 10) % pal.length];
          const j = Math.floor(Math.random() * 14 - 7);
          ctx.fillStyle = `rgb(${p[0] + j}, ${p[1] + j}, ${p[2] + j})`;
          ctx.fillRect(x + 2, y + 2, cw - 4, rh - 4);
          ctx.fillStyle = 'rgba(255,240,210,0.22)'; ctx.fillRect(x + 2, y + 2, cw - 4, 1.5);
          ctx.fillStyle = 'rgba(70,45,20,0.34)'; ctx.fillRect(x + 2, y + rh - 3.5, cw - 4, 1.5);
        }
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(2, 2); tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    }

    function createClapboardTexture() {
      const c = document.createElement('canvas'); c.width = 256; c.height = 256;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#895c3a'; ctx.fillRect(0, 0, 256, 256);
      const planks = 8, ph = 256 / planks;
      for (let i = 0; i < planks; i++) {
        const y0 = i * ph, sh = i % 2 === 0 ? 7 : -6;
        ctx.fillStyle = `rgb(${135 + sh}, ${91 + sh * 0.7}, ${58 + sh * 0.5})`;
        ctx.fillRect(0, y0, 256, ph);
        ctx.fillStyle = 'rgba(20,10,4,0.5)'; ctx.fillRect(0, y0 + ph - 2.5, 256, 2.5);
        ctx.fillStyle = 'rgba(255,225,195,0.14)'; ctx.fillRect(0, y0, 256, 1.5);
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(2, 2); tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    }

    function createFinishedFloorTexture(baseHex, grainHex, seamHex) {
      const c = document.createElement('canvas'); c.width = 512; c.height = 512;
      const ctx = c.getContext('2d');
      ctx.fillStyle = baseHex; ctx.fillRect(0, 0, 512, 512);
      const cols = 6, pw = 512 / cols;
      for (let i = 0; i < cols; i++) {
        const x0 = i * pw;
        for (let g = 0; g < 28; g++) {
          const gx = x0 + Math.random() * pw;
          ctx.strokeStyle = grainHex; ctx.globalAlpha = 0.17 + Math.random() * 0.22;
          ctx.lineWidth = 1.4 + Math.random() * 1.4;
          ctx.beginPath(); ctx.moveTo(gx, 0);
          ctx.bezierCurveTo(gx + Math.sin(g) * 6, 170, gx - Math.cos(g) * 6, 340, gx, 512); ctx.stroke();
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = seamHex;
        ctx.fillRect(x0, 0, 2.5, 512);
        ctx.fillRect(x0, ((i * 157 + 80) % 420) + 40, pw, 2.5);
        ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fillRect(x0 + 2.5, 0, 1.5, 512);
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(3, 3); tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    }

    function createCarraraMarbleTexture() {
      const c = document.createElement('canvas'); c.width = 256; c.height = 256;
      const ctx = c.getContext('2d');
      const g = ctx.createLinearGradient(0, 0, 256, 256);
      g.addColorStop(0, '#f6f8fb'); g.addColorStop(0.5, '#e8edf4'); g.addColorStop(1, '#f8fafc');
      ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256);
      for (let v = 0; v < 22; v++) {
        ctx.beginPath();
        let x = Math.random() * 256, y = 0;
        ctx.moveTo(x, y);
        while (y < 256) { y += 16 + Math.random() * 22; x += (Math.random() - 0.45) * 32; ctx.lineTo(x, y); }
        ctx.strokeStyle = `rgba(100,116,139,${0.14 + Math.random() * 0.24})`;
        ctx.lineWidth = 1 + Math.random() * 2.2; ctx.stroke();
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(2, 1); tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    }

    function createShingleRoofTexture() {
      const c = document.createElement('canvas'); c.width = 256; c.height = 256;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#432e21'; ctx.fillRect(0, 0, 256, 256);
      const rows = 10, cols = 8, rh = 256 / rows, cw = 256 / cols;
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * (cw * 0.5);
        for (let col = -1; col <= cols; col++) {
          const x = col * cw + off, y = r * rh, d = Math.floor(Math.random() * 16 - 8);
          ctx.fillStyle = `rgb(${74 + d}, ${50 + d * 0.7}, ${35 + d * 0.5})`;
          ctx.fillRect(x + 1, y + 1, cw - 2, rh - 2.5);
          ctx.fillStyle = 'rgba(14,7,3,0.55)'; ctx.fillRect(x, y + rh - 2.5, cw, 2.5);
        }
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(3, 2); tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    }

    function createStoneMasonryTexture(baseRGB = [108, 114, 124], moss = false) {
      const c = document.createElement('canvas'); c.width = 256; c.height = 256;
      const ctx = c.getContext('2d');
      ctx.fillStyle = moss ? '#3e4f38' : '#4a505c'; ctx.fillRect(0, 0, 256, 256);
      const rows = 8, cols = 5, rh = 256 / rows, cw = 256 / cols;
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * (cw * 0.5);
        for (let col = -1; col <= cols; col++) {
          const x = col * cw + off, y = r * rh, d = Math.floor(Math.random() * 24 - 12);
          ctx.fillStyle = `rgb(${baseRGB[0] + d}, ${baseRGB[1] + d}, ${baseRGB[2] + d})`;
          ctx.fillRect(x + 2, y + 2, cw - 4, rh - 4);
          if (moss && Math.random() > 0.6) {
            ctx.fillStyle = 'rgba(54, 98, 48, 0.35)';
            ctx.fillRect(x + 2, y + 2, cw - 4, 7);
          }
        }
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(3, 2); tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    }

    function createGroundTexture(bgHex, speckA, speckB) {
      const c = document.createElement('canvas'); c.width = 256; c.height = 256;
      const ctx = c.getContext('2d');
      ctx.fillStyle = bgHex; ctx.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 600; i++) {
        ctx.fillStyle = i % 2 === 0 ? speckA : speckB;
        ctx.fillRect(Math.random() * 256, Math.random() * 256, 3 + Math.random() * 5, 2 + Math.random() * 4);
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(14, 14); tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    }
    const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
    const UNIT_CYL6 = new THREE.CylinderGeometry(1, 1, 1, 6);
    const UNIT_CYL8 = new THREE.CylinderGeometry(1, 1, 1, 8);
    const UNIT_SPHERE = new THREE.DodecahedronGeometry(1, 0);
    const UNIT_CONE4 = new THREE.ConeGeometry(1, 1, 4);

    // Shared Architectural Materials
    const logBarkMat = new THREE.MeshStandardMaterial({ map: createLogBarkTexture(), roughness: 0.8, metalness: 0.04, flatShading: true });
    const sandBrickMat = new THREE.MeshStandardMaterial({ map: createSandBrickTexture(), roughness: 0.86, metalness: 0.02, flatShading: true });
    const clapboardMat = new THREE.MeshStandardMaterial({ map: createClapboardTexture(), roughness: 0.74, metalness: 0.05, flatShading: true });
    const trimWoodMat = new THREE.MeshStandardMaterial({ color: 0x382214, roughness: 0.52, metalness: 0.12, flatShading: true });
    const lightWoodMat = new THREE.MeshStandardMaterial({ color: 0x9c6e44, roughness: 0.56, metalness: 0.08, flatShading: true });
    const marbleMat = new THREE.MeshStandardMaterial({ map: createCarraraMarbleTexture(), roughness: 0.20, metalness: 0.08, flatShading: true });
    const roofMat = new THREE.MeshStandardMaterial({ map: createShingleRoofTexture(), roughness: 0.78, metalness: 0.05, flatShading: true });
    const darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x242d3b, roughness: 0.28, metalness: 0.88, flatShading: true });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4a448, roughness: 0.26, metalness: 0.86, flatShading: true });
    const copperMat = new THREE.MeshStandardMaterial({ color: 0xb85d38, roughness: 0.30, metalness: 0.82, flatShading: true });
    const ceramicMat = new THREE.MeshStandardMaterial({ color: 0xf4f6f9, roughness: 0.18, metalness: 0.05, flatShading: true });
    const mirrorMat = new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.05, metalness: 0.92 });
    const stoneMat = new THREE.MeshStandardMaterial({ map: createStoneMasonryTexture([112, 118, 128], false), roughness: 0.88, flatShading: true });
    const mossyStoneMat = new THREE.MeshStandardMaterial({ map: createStoneMasonryTexture([102, 108, 100], true), roughness: 0.88, flatShading: true });
    const snowCapMat = new THREE.MeshStandardMaterial({ color: 0xeaf2fa, roughness: 0.75, flatShading: true });
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xcbe8ff, transparent: true, opacity: 0.35, roughness: 0.08, side: THREE.DoubleSide });
    const plantMat = new THREE.MeshStandardMaterial({ color: 0x1e6b3a, roughness: 0.84, flatShading: true });
    const potMat = new THREE.MeshStandardMaterial({ color: 0x9a5233, roughness: 0.78, flatShading: true });
    const fireEmissiveMat = new THREE.MeshStandardMaterial({ color: 0xff7b29, emissive: 0xff5500, emissiveIntensity: 2.2, flatShading: true });
    const lampGlowMat = new THREE.MeshStandardMaterial({ color: 0xfff0c2, emissive: 0xffb347, emissiveIntensity: 1.9, flatShading: true });
    const vialGlowMat = new THREE.MeshStandardMaterial({ color: 0x38f2ff, emissive: 0x06b6d4, emissiveIntensity: 1.6, flatShading: true });

    // Book Colors Pool
    const BOOK_MATS = [0x991b1b, 0x1e3a8a, 0x166534, 0x92400e, 0x581c87, 0x0f766e].map(
      (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, flatShading: true })
    );

    // 6 Per-Theme Material Bundles (High-Gloss Polyurethane Hardwood Floors + Fabrics)
    const THEME_MATS = HOUSE_THEMES.map((t) => ({
      floor: new THREE.MeshPhysicalMaterial({
        map: createFinishedFloorTexture(...t.floorColors),
        roughness: 0.16,
        metalness: 0.08,
        clearcoat: 0.75,
        clearcoatRoughness: 0.14
      }),
      rug: new THREE.MeshStandardMaterial({ color: t.rug, roughness: 0.94, flatShading: true }),
      upholstery: new THREE.MeshStandardMaterial({ color: t.upholstery, roughness: 0.88, flatShading: true }),
      duvet: new THREE.MeshStandardMaterial({ color: t.duvet, roughness: 0.86, flatShading: true }),
      accent: new THREE.MeshStandardMaterial({ color: t.accent, roughness: 0.78, flatShading: true }),
      wall: new THREE.MeshStandardMaterial({ color: t.wallTint, roughness: 0.86, flatShading: true })
    }));

    // Dynamic Tracking Arrays
    const allDoorPivots = [];
    const allHouseRefs = { winter: [], desert: [], forest: [] };
    const warmPointLights = [];
    function addBox(parent, w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0, shadow = false) {
      const m = new THREE.Mesh(UNIT_BOX, mat);
      m.scale.set(w, h, d);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      if (shadow) m.castShadow = true;
      m.receiveShadow = true;
      parent.add(m);
      return m;
    }

    // A storey's floor: ground to stand on, never a wall (a head going up the stairs passes its edge).
    function floorOnly(mesh) { mesh.userData.floorOnly = true; return mesh; }

    function addCyl(parent, r, h, mat, x, y, z, rx = 0, ry = 0, rz = 0, seg8 = false, shadow = false) {
      const m = new THREE.Mesh(seg8 ? UNIT_CYL8 : UNIT_CYL6, mat);
      m.scale.set(r, h, r);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      if (shadow) m.castShadow = true;
      m.receiveShadow = true;
      parent.add(m);
      return m;
    }

    // =========================================================================
    // 5. SHARED ARCHITECTURAL COMPONENTS (WINDOWS, DOORWAYS, CENTER-SPINE STAIRS)
    function buildWindow(parent, x, y, z, w, h, rotY = 0) {
      const wg = new THREE.Group();
      wg.position.set(x, y, z); wg.rotation.y = rotY;
      parent.add(wg);
      const ft = 0.09, depth = 0.26;
      addBox(wg, w + ft * 2, ft, depth, trimWoodMat, 0,  h / 2 + ft / 2, 0);
      addBox(wg, w + ft * 2, ft, depth, trimWoodMat, 0, -h / 2 - ft / 2, 0);
      addBox(wg, ft, h, depth, trimWoodMat, -w / 2 - ft / 2, 0, 0);
      addBox(wg, ft, h, depth, trimWoodMat,  w / 2 + ft / 2, 0, 0);
      // Multi-pane mullions
      addBox(wg, 0.04, h, 0.05, trimWoodMat, 0, 0, 0);
      addBox(wg, w, 0.04, 0.05, trimWoodMat, 0, 0.04, 0);
      const pane = new THREE.Mesh(UNIT_BOX, glassMat);
      pane.scale.set(w, h, 0.015);
      wg.add(pane);
      // Marble Header & Sill Flashing + Dark-Wood Trim Rails
      addBox(wg, w + 0.28, 0.10, 0.14, marbleMat,   0,  h / 2 + ft + 0.05, 0.09);
      addBox(wg, w + 0.32, 0.035, 0.16, trimWoodMat, 0,  h / 2 + ft + 0.11, 0.09);
      addBox(wg, w + 0.28, 0.09, 0.16, marbleMat,   0, -h / 2 - ft - 0.045, 0.10);
      addBox(wg, w + 0.32, 0.035, 0.18, trimWoodMat, 0, -h / 2 - ft - 0.10, 0.10);
    }

    function buildDoorAssembly(parent, x, yFloor, z, rotY = 0) {
      const dg = new THREE.Group();
      dg.position.set(x, yFloor, z); dg.rotation.y = rotY;
      parent.add(dg);
      // Full 3D Wooden Door Frame (Unobstructed Opening)
      addBox(dg, 0.11, 2.34, 0.34, trimWoodMat, -0.75, 1.17, 0, 0, 0, 0, true);
      addBox(dg, 0.11, 2.34, 0.34, trimWoodMat,  0.75, 1.17, 0, 0, 0, 0, true);
      addBox(dg, 1.66, 0.12, 0.36, trimWoodMat,  0,    2.38, 0, 0, 0, 0, true);
      // Marble Header Flashing + Trim
      addBox(dg, 1.84, 0.11, 0.14, marbleMat,   0, 2.50, 0.12);
      addBox(dg, 1.90, 0.04, 0.17, trimWoodMat, 0, 2.57, 0.12);
      // Visible, shallow approach steps bridge the raised foundation from the street.
      floorOnly(addBox(dg, 1.60, 0.06, 0.38, marbleMat, 0, -0.02, 0.02));
      floorOnly(addBox(dg, 1.72, 0.22, 0.44, stoneMat, 0, -yFloor + 0.11, 0.91));
      floorOnly(addBox(dg, 1.68, 0.44, 0.46, stoneMat, 0, -yFloor + 0.22, 0.48));

      // Hinged Paneled Wooden Door (Starts OPEN)
      const pivot = new THREE.Group();
      pivot.position.set(-0.69, 0, -0.04);
      dg.add(pivot);
      addBox(pivot, 1.38, 2.30, 0.07, clapboardMat, 0.69, 1.15, 0, 0, 0, 0, true);
      addBox(pivot, 1.06, 0.80, 0.09, trimWoodMat,  0.69, 1.65, 0);
      addBox(pivot, 1.06, 0.80, 0.09, trimWoodMat,  0.69, 0.60, 0);
      addBox(pivot, 0.07, 0.07, 0.18, brassMat,     1.24, 1.10, 0);
      allDoorPivots.push(pivot);
      // In the game the doorway is a way in (owner 2026-12-07: "you can't go inside the houses"): the frame's
      // trim and the open leaf are drawn but never stop the player (the wall either side does).
      dg.userData.townDoor = true;
      dg.traverse((o) => { if (o.isMesh && !o.userData.floorOnly) o.userData.walkThrough = true; });
    }

    // Center-Metal-Spine Staircase (ZERO Side Supports!)
    function buildCenterSpineStairs(parent, x, startY, endY, startZ, endZ, treadMat, numSteps = 11, treadW = 1.40) {
      const sg = new THREE.Group(); parent.add(sg);
      sg.userData.townStairRoute={x,startY,endY,startZ,endZ,width:treadW};
      const totalRise = endY - startY, totalRun = startZ - endZ;
      const stepRise = totalRise / numSteps, stepRun = totalRun / numSteps;
      const spineLen = Math.hypot(totalRise, totalRun) + 0.1;
      const spineAngle = Math.atan2(totalRise, totalRun);
      const midY = (startY + endY) / 2 - 0.15, midZ = (startZ + endZ) / 2;

      // Single Central Brushed Dark-Steel I-Beam Mono-Stringer
      addBox(sg, 0.20, 0.22, spineLen, darkSteelMat, x, midY, midZ, spineAngle, 0, 0, true);
      addBox(sg, 0.28, 0.04, spineLen, darkSteelMat, x, midY + 0.11, midZ, spineAngle, 0, 0);
      addBox(sg, 0.28, 0.04, spineLen, darkSteelMat, x, midY - 0.11, midZ, spineAngle, 0, 0);

      // Floating Finished-Wood Treads + Welded Central Metal Saddle Brackets Underneath
      for (let i = 0; i < numSteps; i++) {
        const sy = startY + (i + 1) * stepRise;
        const sz = startZ - (i + 0.5) * stepRun;
        Object.assign(addBox(sg, treadW, 0.085, Math.max(0.36, Math.abs(stepRun)+0.035), treadMat, x, sy - 0.04, sz, 0, 0, 0, true).userData, { stepTread: true, floorOnly: true });
        addBox(sg, 0.30, 0.045, 0.22, darkSteelMat, x, sy - 0.10, sz);
        addBox(sg, 0.16, 0.14, 0.16, darkSteelMat, x, sy - 0.16, sz);
      }
      // A landing plate from the top tread to the loft floor: the gap between them (0.1-0.2 m) let a foot drop
      // through to the ground floor. Its far half lies just under the loft's own floor.
      const lastZ = startZ - (numSteps - 0.5) * stepRun, dirZ = Math.sign(stepRun) || 1;
      Object.assign(addBox(sg, treadW, 0.06, 0.46, treadMat, x, endY - 0.04, lastZ - dirZ * (0.18 + 0.23)).userData, { floorOnly: true });
      // In the game the treads are steps to climb (floors), and the stringer and brackets under them never stop the
      // player on the way up (owner 2026-12-07: enter and explore the houses).
      sg.traverse((o) => { if (o.isMesh && !o.userData.floorOnly) o.userData.walkThrough = true; });
    }

    // =========================================================================
    // 6. MASTER CARPENTRY & 3X DENSE BESPOKE INTERIOR FURNISHING ENGINE
    // =========================================================================
    function addCarpentryMoldings(parent, w, d, yFloor, hWall, wallMat) {
      const hw = w / 2, hd = d / 2;
      // Continuous Baseboard Molding (4 interior perimeter walls, leaving front doorway gap)
      addBox(parent, w, 0.14, 0.05, trimWoodMat, 0, yFloor + 0.07, -hd + 0.03);
      addBox(parent, 0.05, 0.14, d, trimWoodMat, -hw + 0.03, yFloor + 0.07, 0);
      addBox(parent, 0.05, 0.14, d, trimWoodMat,  hw - 0.03, yFloor + 0.07, 0);
      // Wainscoting Lower Wall Paneling + Chair Rail
      addBox(parent, w, 0.88, 0.03, wallMat,     0, yFloor + 0.52, -hd + 0.02);
      addBox(parent, w, 0.06, 0.06, trimWoodMat, 0, yFloor + 0.98, -hd + 0.03);
      addBox(parent, 0.03, 0.88, d, wallMat,     -hw + 0.02, yFloor + 0.52, 0);
      addBox(parent, 0.06, 0.06, d, trimWoodMat, -hw + 0.03, yFloor + 0.98, 0);
      addBox(parent, 0.03, 0.88, d, wallMat,      hw - 0.02, yFloor + 0.52, 0);
      addBox(parent, 0.06, 0.06, d, trimWoodMat,  hw - 0.03, yFloor + 0.98, 0);
      // Crown Molding along Ceiling Edges
      // (In the game the ceiling trim and joists are overhead only: a head going up the stairs passes them.)
      addBox(parent, w, 0.12, 0.08, trimWoodMat, 0, yFloor + hWall - 0.06, -hd + 0.04).userData.walkThrough = true;
      addBox(parent, 0.08, 0.12, d, trimWoodMat, -hw + 0.04, yFloor + hWall - 0.06, 0).userData.walkThrough = true;
      addBox(parent, 0.08, 0.12, d, trimWoodMat,  hw - 0.04, yFloor + hWall - 0.06, 0).userData.walkThrough = true;
      // Exposed Structural Timber Ceiling Joists
      for (let x = -hw + 1.0; x <= hw - 1.0; x += 1.55) {
        addBox(parent, 0.14, 0.16, d - 0.1, trimWoodMat, x, yFloor + hWall - 0.08, 0).userData.walkThrough = true;
      }
    }

    function addFilledBookcase(parent, x, y, z, rotY = 0, tall = true) {
      const bg = new THREE.Group(); bg.position.set(x, y, z); bg.rotation.y = rotY; parent.add(bg);
      const h = tall ? 2.15 : 1.15;
      addBox(bg, 1.25, h, 0.34, trimWoodMat, 0, h / 2, 0);
      const shelves = tall ? 4 : 2;
      for (let s = 0; s < shelves; s++) {
        const sy = 0.34 + s * 0.44;
        addBox(bg, 1.14, 0.04, 0.30, lightWoodMat, 0, sy, 0.02);
        // Colorful low-poly books
        for (let b = 0; b < 5; b++) {
          const bm = BOOK_MATS[(s * 3 + b) % BOOK_MATS.length];
          addBox(bg, 0.14, 0.24 + (b % 2) * 0.05, 0.20, bm, -0.42 + b * 0.20, sy + 0.15, 0.03);
        }
      }
    }

    function addDiningChair(parent, x, y, z, rotY, seatMat) {
      const cg = new THREE.Group(); cg.position.set(x, y, z); cg.rotation.y = rotY; parent.add(cg);
      addBox(cg, 0.44, 0.06, 0.44, seatMat, 0, 0.46, 0);
      addBox(cg, 0.44, 0.50, 0.05, trimWoodMat, 0, 0.72, -0.20);
      [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]].forEach(([lx, lz]) => {
        addBox(cg, 0.05, 0.46, 0.05, trimWoodMat, lx, 0.23, lz);
      });
    }

    function addPottedPlant(parent, x, y, z, s = 1.0) {
      addCyl(parent, 0.18 * s, 0.34 * s, potMat, x, y + 0.17 * s, z);
      const f = new THREE.Mesh(UNIT_SPHERE, plantMat);
      f.scale.set(0.32 * s, 0.36 * s, 0.32 * s);
      f.position.set(x, y + 0.52 * s, z);
      parent.add(f);
    }

    function addChandelier(parent, x, y, z) {
      addCyl(parent, 0.025, 0.48, darkSteelMat, x, y + 0.24, z);
      addCyl(parent, 0.52, 0.05, darkSteelMat, x, y, z, 0, 0, 0, true);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        addCyl(parent, 0.05, 0.14, lampGlowMat, x + Math.cos(a) * 0.44, y + 0.09, z + Math.sin(a) * 0.44);
      }
    }

    // Populates ALL Downstairs + Upstairs Rooms with 3x Furniture Density + Bespoke Theme Props
    function populateRichHouseInterior(groundGroup, upperGroup, themeIdx, bounds) {
      const mats = THEME_MATS[themeIdx];
      const yG = 0.62;  // Ground floor top
      const yU = 3.70;  // Upstairs floor top

      // --- 1. MASTER CARPENTRY MOLDINGS (DOWNSTAIRS & UPSTAIRS) ---
      addCarpentryMoldings(groundGroup, bounds.w, bounds.d, yG, 2.95, mats.wall);
      addCarpentryMoldings(upperGroup, bounds.w, bounds.d, yU, 2.55, mats.wall);

      // --- 2. DOWNSTAIRS LIVING / PARLOR (Left/Center Side) ---
      const livX = -1.65;
      // Patterned Woven Area Rug
      addBox(groundGroup, 2.9, 0.025, 2.6, mats.rug, livX, yG + 0.015, 0.35);
      addBox(groundGroup, 2.5, 0.03, 2.2, mats.accent, livX, yG + 0.018, 0.35);

      // Detailed Fireplace / Hearth with Veined Marble Trim, Glowing Embers, Mantle & Framed Painting
      const fpX = -bounds.w / 2 + 0.40;
      addBox(groundGroup, 0.68, 2.85, 1.75, stoneMat, fpX, yG + 1.42, 0.35);
      addBox(groundGroup, 0.78, 0.12, 1.92, marbleMat, fpX + 0.04, yG + 1.25, 0.35);
      addBox(groundGroup, 0.82, 0.045, 1.96, trimWoodMat, fpX + 0.04, yG + 1.33, 0.35);
      addBox(groundGroup, 0.34, 0.34, 0.84, fireEmissiveMat, fpX + 0.22, yG + 0.26, 0.35);
      // Framed Painting above Mantle
      addBox(groundGroup, 0.06, 0.82, 1.15, trimWoodMat, fpX + 0.36, yG + 1.95, 0.35);
      addBox(groundGroup, 0.07, 0.68, 1.00, mats.accent, fpX + 0.37, yG + 1.95, 0.35);

      // Plush Sofa with Backrest, Armrests & Throw Pillows
      addBox(groundGroup, 0.82, 0.40, 1.95, mats.upholstery, livX + 1.0, yG + 0.20, 0.35);
      addBox(groundGroup, 0.22, 0.78, 1.95, mats.upholstery, livX + 1.32, yG + 0.42, 0.35);
      addBox(groundGroup, 0.82, 0.56, 0.16, mats.upholstery, livX + 1.0, yG + 0.30, -0.56);
      addBox(groundGroup, 0.82, 0.56, 0.16, mats.upholstery, livX + 1.0, yG + 0.30,  1.26);
      // Throw pillows
      addBox(groundGroup, 0.16, 0.26, 0.28, mats.accent, livX + 1.12, yG + 0.50, -0.30, 0, 0.2, 0.15);
      addBox(groundGroup, 0.16, 0.26, 0.28, mats.rug,    livX + 1.12, yG + 0.50,  1.00, 0, -0.2, 0.15);

      // Matching Armchair
      addBox(groundGroup, 0.76, 0.38, 0.78, mats.upholstery, livX - 0.1, yG + 0.19, 1.55);
      addBox(groundGroup, 0.76, 0.72, 0.18, mats.upholstery, livX - 0.1, yG + 0.38, 1.88);

      // Coffee Table with Books & Tea Set
      addBox(groundGroup, 0.76, 0.06, 1.20, lightWoodMat, livX, yG + 0.42, 0.35);
      [[-0.32, -0.52], [0.32, -0.52], [-0.32, 0.52], [0.32, 0.52]].forEach(([lx, lz]) => {
        addBox(groundGroup, 0.05, 0.42, 0.05, trimWoodMat, livX + lx, yG + 0.21, 0.35 + lz);
      });
      addBox(groundGroup, 0.24, 0.05, 0.18, BOOK_MATS[0], livX - 0.12, yG + 0.47, 0.15, 0, 0.25, 0);
      addCyl(groundGroup, 0.09, 0.14, ceramicMat, livX + 0.12, yG + 0.52, 0.55); // Teapot
      addCyl(groundGroup, 0.045, 0.07, ceramicMat, livX - 0.08, yG + 0.48, 0.62); // Cup

      // Sideboard Credenza, Tall Bookcase, Entry Bench (Clear of Doorway) & Potted Plants
      addBox(groundGroup, 1.35, 0.74, 0.44, trimWoodMat, -2.55, yG + 0.37, bounds.d / 2 - 0.34);
      addBox(groundGroup, 1.40, 0.05, 0.48, marbleMat,   -2.55, yG + 0.76, bounds.d / 2 - 0.34);
      addFilledBookcase(groundGroup, fpX + 0.22, yG, -1.55, Math.PI / 2, true);
      addPottedPlant(groundGroup, -2.95, yG, bounds.d / 2 - 0.95, 1.0);
      addPottedPlant(groundGroup,  2.85, yG, bounds.d / 2 - 0.55, 0.9);
      addChandelier(groundGroup, livX + 0.2, yG + 2.45, 0.35);

      // --- 3. DOWNSTAIRS FULL KITCHEN & DINING (Back Wall) ---
      const kitZ = -bounds.d / 2 + 0.52;
      // L-Shaped Cabinets with Brass Handles, Veined Marble Countertops & Marble Backsplash Flashing
      addBox(groundGroup, 3.3, 0.84, 0.74, trimWoodMat, -1.65, yG + 0.42, kitZ);
      addBox(groundGroup, 3.38, 0.07, 0.80, marbleMat,  -1.65, yG + 0.87, kitZ);
      addBox(groundGroup, 3.34, 0.50, 0.05, marbleMat,  -1.65, yG + 1.15, kitZ - 0.36);
      addBox(groundGroup, 3.38, 0.04, 0.08, trimWoodMat,-1.65, yG + 1.42, kitZ - 0.36);
      // Recessed Sink & Brass Faucet
      addBox(groundGroup, 0.62, 0.04, 0.44, darkSteelMat, -2.45, yG + 0.90, kitZ + 0.02);
      addCyl(groundGroup, 0.025, 0.24, brassMat, -2.45, yG + 1.02, kitZ - 0.22);
      // Iron Range Stove with Hood & Simmering Copper Pot
      addBox(groundGroup, 0.86, 0.88, 0.78, darkSteelMat, -0.75, yG + 0.44, kitZ + 0.02);
      addBox(groundGroup, 0.92, 0.38, 0.66, darkSteelMat, -0.75, yG + 2.05, kitZ - 0.04);
      addCyl(groundGroup, 0.16, 0.18, copperMat, -0.75, yG + 0.98, kitZ + 0.04);
      // Upper Wall Shelves with Stacked Plates & Jars
      addBox(groundGroup, 1.75, 0.05, 0.26, lightWoodMat, -2.30, yG + 1.75, kitZ - 0.24);
      [-2.75, -2.35, -1.95].forEach((px, pi) => {
        addCyl(groundGroup, 0.12, 0.09, ceramicMat, px, yG + 1.82, kitZ - 0.22);
        addCyl(groundGroup, 0.06, 0.16, pi === 1 ? copperMat : brassMat, px + 0.16, yG + 1.85, kitZ - 0.22);
      });

      // Formal Dining Table with Cloth Runner, 4 Chairs, Plates, Goblets & Candles
      const dinX = 0.55, dinZ = -2.25;
      addBox(groundGroup, 1.55, 0.07, 1.05, lightWoodMat, dinX, yG + 0.74, dinZ);
      addBox(groundGroup, 1.60, 0.02, 0.34, mats.accent,  dinX, yG + 0.785, dinZ);
      [[-0.66, -0.42], [0.66, -0.42], [-0.66, 0.42], [0.66, 0.42]].forEach(([lx, lz]) => {
        addBox(groundGroup, 0.06, 0.74, 0.06, trimWoodMat, dinX + lx, yG + 0.37, dinZ + lz);
      });
      addDiningChair(groundGroup, dinX - 0.42, yG, dinZ - 0.68, 0, mats.upholstery);
      addDiningChair(groundGroup, dinX + 0.42, yG, dinZ - 0.68, 0, mats.upholstery);
      addDiningChair(groundGroup, dinX - 0.42, yG, dinZ + 0.68, Math.PI, mats.upholstery);
      addDiningChair(groundGroup, dinX + 0.42, yG, dinZ + 0.68, Math.PI, mats.upholstery);
      // Plates, Goblets & Center Candle
      [[-0.42, -0.28], [0.42, -0.28], [-0.42, 0.28], [0.42, 0.28]].forEach(([px, pz]) => {
        addCyl(groundGroup, 0.13, 0.02, ceramicMat, dinX + px, yG + 0.79, dinZ + pz);
        addCyl(groundGroup, 0.04, 0.11, brassMat,   dinX + px + 0.16, yG + 0.83, dinZ + pz);
      });
      addCyl(groundGroup, 0.04, 0.18, lampGlowMat, dinX, yG + 0.87, dinZ);

      // --- 4. BESPOKE SIGNATURE PROPS PER HOUSE THEME (#1 - #6) ---
      if (themeIdx === 0) {
        // #1 Hearthkeeper: Grand Trophy Shield & Crossed Swords above Mantle + Firewood Rack
        addCyl(groundGroup, 0.28, 0.06, brassMat, fpX + 0.39, yG + 2.48, 0.35, 0, 0, Math.PI / 2);
        addBox(groundGroup, 0.42, 0.48, 0.62, logBarkMat, fpX + 0.24, yG + 0.24, 1.55);
      } else if (themeIdx === 1) {
        // #2 Master Carpenter: Drafting Workbench with Blueprints, Lumber Rack & Hand Saw
        addBox(groundGroup, 1.35, 0.08, 0.75, lightWoodMat, 0.35, yG + 0.82, 1.95);
        addBox(groundGroup, 1.25, 0.78, 0.08, trimWoodMat,  0.35, yG + 0.40, 1.95);
        addBox(groundGroup, 0.72, 0.02, 0.48, ceramicMat,   0.35, yG + 0.87, 1.95); // Blueprint sheet
        addBox(groundGroup, 0.45, 0.03, 0.10, darkSteelMat, 0.78, yG + 0.88, 2.05, 0, 0.3, 0); // Saw
      } else if (themeIdx === 2) {
        // #3 Culinary & Banquet: Butcher-Block Kitchen Island + Hanging Copper Pot Rack
        addBox(groundGroup, 1.45, 0.84, 0.78, lightWoodMat, -1.65, yG + 0.42, kitZ + 1.38);
        addBox(groundGroup, 1.50, 0.08, 0.84, marbleMat,    -1.65, yG + 0.86, kitZ + 1.38);
        addBox(groundGroup, 1.30, 0.05, 0.42, darkSteelMat, -1.65, yG + 2.28, kitZ + 1.38);
        [-2.05, -1.65, -1.25].forEach((cx) => addCyl(groundGroup, 0.12, 0.14, copperMat, cx, yG + 2.12, kitZ + 1.38));
      } else if (themeIdx === 3) {
        // #4 Weaver's Tapestry Villa: Standing Wooden Loom with Woven Cloth & Draped Tapestry
        addBox(groundGroup, 0.12, 1.95, 0.12, trimWoodMat,  0.20, yG + 0.98, 1.60);
        addBox(groundGroup, 0.12, 1.95, 0.12, trimWoodMat,  0.20, yG + 0.98, 2.65);
        addBox(groundGroup, 0.14, 0.12, 1.18, trimWoodMat,  0.20, yG + 1.92, 2.12);
        addBox(groundGroup, 0.04, 1.35, 0.88, mats.accent,  0.20, yG + 1.15, 2.12); // Woven cloth
      } else if (themeIdx === 4) {
        // #5 Scholar's Library Manor: Extra Floor-to-Ceiling Bookshelf + Brass Globe Stand
        addFilledBookcase(groundGroup, 0.45, yG, 2.15, Math.PI, true);
        addCyl(groundGroup, 0.16, 0.78, trimWoodMat, -0.35, yG + 0.39, 1.95);
        const globe = new THREE.Mesh(UNIT_SPHERE, brassMat);
        globe.scale.setScalar(0.24); globe.position.set(-0.35, yG + 0.96, 1.95);
        groundGroup.add(globe);
      } else if (themeIdx === 5) {
        // #6 Botanist & Apothecary: Herbalist Workbench with Glowing Glass Vials & Terraced Planters
        addBox(groundGroup, 1.35, 0.82, 0.62, lightWoodMat, 0.35, yG + 0.41, 1.95);
        [-0.05, 0.18, 0.42, 0.65].forEach((vx, vi) => {
          addCyl(groundGroup, 0.05, 0.18, vi % 2 === 0 ? vialGlowMat : mats.accent, vx, yG + 0.92, 1.95);
        });
        addPottedPlant(groundGroup, -0.45, yG, 1.95, 1.15);
      }

      // --- 5. UPSTAIRS LANDING BALUSTRADES (WOOD & METAL) + MARBLE EDGE FLASHING ---
      const railX = bounds.stairX - 0.86;
      addBox(upperGroup, 0.08, 0.10, 4.15, marbleMat,   railX, yU - 0.04, -0.05); // Landing marble edge
      addBox(upperGroup, 0.09, 0.07, 4.15, trimWoodMat, railX, yU + 0.86, -0.05); // Top wooden handrail
      for (let bz = -2.0; bz <= 1.95; bz += 0.44) {
        addBox(upperGroup, 0.035, 0.86, 0.035, darkSteelMat, railX, yU + 0.43, bz); // Metal balusters
      }

      // --- 6. UPSTAIRS MASTER BEDROOM (Back-Left Quadrant) ---
      const bedX = -2.15, bedZ = -1.65;
      addBox(upperGroup, 2.75, 0.025, 2.55, mats.rug, bedX, yU + 0.015, bedZ + 0.2);
      // Four-Poster / Paneled Wood Bed with Mattress, Folded Duvet & Pillows
      addBox(upperGroup, 1.85, 0.34, 2.15, trimWoodMat, bedX, yU + 0.17, bedZ);
      addBox(upperGroup, 1.92, 1.05, 0.12, trimWoodMat, bedX, yU + 0.54, bedZ - 1.06);
      addBox(upperGroup, 1.76, 0.24, 2.02, ceramicMat,  bedX, yU + 0.42, bedZ + 0.04); // Mattress
      addBox(upperGroup, 1.80, 0.18, 1.48, mats.duvet,  bedX, yU + 0.48, bedZ + 0.32); // Folded duvet
      addBox(upperGroup, 0.64, 0.15, 0.38, mats.accent, bedX - 0.42, yU + 0.60, bedZ - 0.72);
      addBox(upperGroup, 0.64, 0.15, 0.38, mats.accent, bedX + 0.42, yU + 0.60, bedZ - 0.72);
      // Dual Nightstands with Glowing Bedside Lamps
      [-1.25, 1.25].forEach((nx) => {
        addBox(upperGroup, 0.48, 0.56, 0.46, trimWoodMat, bedX + nx, yU + 0.28, bedZ - 0.78);
        addCyl(upperGroup, 0.09, 0.22, lampGlowMat, bedX + nx, yU + 0.69, bedZ - 0.78);
      });
      // Tall Paneled Wardrobe & Dresser with Mirror
      addBox(upperGroup, 0.58, 2.05, 1.25, trimWoodMat, -bounds.w / 2 + 0.42, yU + 1.02, bedZ + 0.2);
      addBox(upperGroup, 1.15, 0.78, 0.48, lightWoodMat, bedX, yU + 0.39, bedZ + 1.82);
      addBox(upperGroup, 0.82, 0.85, 0.05, mirrorMat,    bedX, yU + 1.25, bedZ + 1.98);

      // --- 7. UPSTAIRS PRIVATE BATHROOM (Front-Left Partitioned Room) ---
      const bathX = -2.35, bathZ = 2.05;
      // Partition Wall with Framed Archway
      addBox(upperGroup, 2.75, 2.45, 0.12, mats.wall, bathX, yU + 1.22, bathZ - 1.28);
      addBox(upperGroup, 0.12, 2.45, 1.15, mats.wall, bathX + 1.38, yU + 1.22, bathZ - 0.72);
      // Veined Carrara Marble Bathroom Floor & Flashing Trim
      addBox(upperGroup, 2.75, 0.04, 2.45, marbleMat,   bathX, yU + 0.02, bathZ);
      addBox(upperGroup, 2.78, 0.06, 0.08, trimWoodMat, bathX, yU + 0.05, bathZ - 1.22);
      // Deep Soaking Tub with Brass Faucet
      addBox(upperGroup, 1.55, 0.58, 0.78, ceramicMat, bathX - 0.35, yU + 0.30, bathZ + 0.65);
      addBox(upperGroup, 1.38, 0.42, 0.62, glassMat,   bathX - 0.35, yU + 0.42, bathZ + 0.65);
      addCyl(upperGroup, 0.03, 0.28, brassMat, bathX - 1.02, yU + 0.66, bathZ + 0.65);
      // Wood Vanity with Marble Top, Basin Sink & Mirror
      addBox(upperGroup, 1.05, 0.78, 0.50, trimWoodMat, bathX + 0.35, yU + 0.39, bathZ - 0.95);
      addBox(upperGroup, 1.10, 0.06, 0.54, marbleMat,   bathX + 0.35, yU + 0.81, bathZ - 0.95);
      addBox(upperGroup, 0.72, 0.75, 0.04, mirrorMat,   bathX + 0.35, yU + 1.45, bathZ - 1.18);
      // Toilet & Towel Rail with Folded Towels
      addBox(upperGroup, 0.42, 0.42, 0.52, ceramicMat, bathX - 0.85, yU + 0.21, bathZ - 0.88);
      addBox(upperGroup, 0.42, 0.62, 0.22, ceramicMat, bathX - 0.85, yU + 0.52, bathZ - 1.06);
      addBox(upperGroup, 0.06, 0.06, 0.65, brassMat,   bathX - 1.26, yU + 1.15, bathZ - 0.10);
      addBox(upperGroup, 0.10, 0.38, 0.32, mats.accent, bathX - 1.22, yU + 0.98, bathZ - 0.10);

      // --- 8. UPSTAIRS LOFT / STUDY NOOK (Near Landing) ---
      const stuX = 0.05, stuZ = 2.25;
      addBox(upperGroup, 1.18, 0.06, 0.62, lightWoodMat, stuX, yU + 0.74, stuZ);
      addBox(upperGroup, 0.06, 0.74, 0.56, trimWoodMat,  stuX - 0.52, yU + 0.37, stuZ);
      addBox(upperGroup, 0.06, 0.74, 0.56, trimWoodMat,  stuX + 0.52, yU + 0.37, stuZ);
      addDiningChair(upperGroup, stuX, yU, stuZ - 0.55, 0, mats.upholstery);
      addCyl(upperGroup, 0.07, 0.20, lampGlowMat, stuX + 0.38, yU + 0.87, stuZ + 0.12); // Desk lantern
      addBox(upperGroup, 0.85, 0.44, 0.46, trimWoodMat, stuX, yU + 0.22, stuZ + 0.92); // Wooden storage trunk
      addFilledBookcase(upperGroup, stuX + 0.92, yU, stuZ + 0.72, Math.PI, false);
    }

    // =========================================================================
    // 7. THREE SIGNATURE TERRITORY HOUSE BUILDERS (WITH 3-STAGE CUTAWAY GROUPS)
    // =========================================================================

    // --- HOUSE A: SQUARE LOG CABIN (WINTER) ---
    // The pieces the game reads (towns/townHouses.mjs): the cutaway groups and the doorway.
    function houseRefs(root, groundGroup, upperGroup, roofGroup, themeIdx) {
      let door = null, stairRoute = null;
      const treads = [];
      root.updateMatrixWorld(true); // the root is still unplaced: world positions here are the house's own
      root.traverse((o) => {
        if (!door && o.userData?.townDoor) door = o;
        if(o.userData?.townStairRoute) stairRoute=o.userData.townStairRoute;
        if (o.userData?.stepTread) treads.push(o.getWorldPosition(new THREE.Vector3()));
      });
      treads.sort((a, b) => a.y - b.y);
      const stairs = treads.length ? { bottom: treads[0].toArray(), top: treads[treads.length - 1].toArray(), steps: treads.length } : null;
      const doorAt = door ? door.getWorldPosition(new THREE.Vector3()).toArray() : null;
      const doorDir = door ? door.getWorldDirection(new THREE.Vector3()).setY(0).normalize().toArray() : null;
      const fp = new THREE.Box3().setFromObject(groundGroup);
      // The storey walls (the camera's arm stops at them indoors): tall pieces and the long wall logs.
      const box = new THREE.Box3(), size = new THREE.Vector3();
      const shell = { ground: [], upper: [] };
      for (const [level, group] of [['ground', groundGroup], ['upper', upperGroup]]) {
        group.traverse((o) => {
          if (!o.isMesh || o.userData.walkThrough || o.userData.floorOnly || o.material?.transparent) return;
          box.setFromObject(o).getSize(size);
          if (size.y >= 2.0 || (o.material === logBarkMat && Math.max(size.x, size.z) >= 3)) shell[level].push(o);
        });
      }
      root.userData.townHouse = { themeIdx, name: HOUSE_THEMES[themeIdx]?.name || 'House' };
      return {
        root, groundGroup, upperGroup, roofGroup, door, doorAt, doorDir, stairs, stairRoute, themeIdx, shell,
        name: HOUSE_THEMES[themeIdx]?.name || 'House',
        footprint: { minX: fp.min.x, maxX: fp.max.x, minZ: fp.min.z, maxZ: fp.max.z }, floorY: 0.62, upperY: 3.70,
      };
    }

    function createWinterLogCabin(themeIdx) {
      const root = new THREE.Group();
      const groundGroup = new THREE.Group();
      const upperGroup = new THREE.Group();
      const roofGroup = new THREE.Group();
      root.add(groundGroup, upperGroup, roofGroup);
      const floorMat = THEME_MATS[themeIdx].floor;

      // Foundation + Veined Marble Water-Table Flashing + Trim Rails
      addBox(groundGroup, 8.8, 0.56, 8.8, stoneMat, 0, 0.28, 0, 0, 0, 0, true);
      addBox(groundGroup, 3.6, 0.38, 0.08, marbleMat, -2.6, 0.34,  4.42);
      addBox(groundGroup, 3.6, 0.38, 0.08, marbleMat,  2.6, 0.34,  4.42);
      addBox(groundGroup, 8.88, 0.38, 0.08, marbleMat, 0,   0.34, -4.42);
      addBox(groundGroup, 0.08, 0.38, 8.88, marbleMat, -4.42, 0.34, 0);
      addBox(groundGroup, 0.08, 0.38, 8.88, marbleMat,  4.42, 0.34, 0);
      [0.12, 0.55].forEach((ty) => {
        addBox(groundGroup, 3.65, 0.05, 0.12, trimWoodMat, -2.6, ty,  4.43);
        addBox(groundGroup, 3.65, 0.05, 0.12, trimWoodMat,  2.6, ty,  4.43);
        addBox(groundGroup, 8.94, 0.05, 0.12, trimWoodMat,  0,   ty, -4.43);
        addBox(groundGroup, 0.12, 0.05, 8.94, trimWoodMat, -4.43, ty, 0);
        addBox(groundGroup, 0.12, 0.05, 8.94, trimWoodMat,  4.43, ty, 0);
      });

      // Stacked Horizontal Faceted Timber Logs (split into Ground & Upper groups for Cutaway)
      const logR = 0.18, logStep = 0.34, courses = 17;
      for (let i = 0; i < courses; i++) {
        const y = 0.72 + i * logStep;
        const target = y < 3.62 ? groundGroup : upperGroup;
        const isDoorRow = y < 2.95;
        addCyl(target, logR, 9.45, logBarkMat, 0, y, -4.28, 0, 0, Math.PI / 2, false, true);
        addCyl(target, logR, 9.45, logBarkMat, -4.28, y + 0.08, 0, Math.PI / 2, 0, 0, false, true);
        addCyl(target, logR, 9.45, logBarkMat,  4.28, y + 0.08, 0, Math.PI / 2, 0, 0, false, true);
        if (isDoorRow) {
          addCyl(target, logR, 3.95, logBarkMat, -2.74, y, 4.28, 0, 0, Math.PI / 2, false, true);
          addCyl(target, logR, 3.95, logBarkMat,  2.74, y, 4.28, 0, 0, Math.PI / 2, false, true);
        } else {
          addCyl(target, logR, 9.45, logBarkMat, 0, y, 4.28, 0, 0, Math.PI / 2, false, true);
        }
      }

      // Corner Pilasters (with plinths & capitals)
      [[-4.28, 4.28], [4.28, 4.28], [-4.28, -4.28], [4.28, -4.28]].forEach(([cx, cz]) => {
        addBox(groundGroup, 0.24, 3.04, 0.24, trimWoodMat, cx, 2.08, cz);
        addBox(groundGroup, 0.32, 0.16, 0.32, trimWoodMat, cx, 0.64, cz);
        addBox(upperGroup,  0.24, 2.86, 0.24, trimWoodMat, cx, 5.02, cz);
        addBox(upperGroup,  0.32, 0.16, 0.32, trimWoodMat, cx, 6.42, cz);
      });

      buildDoorAssembly(groundGroup, 0, 0.60, 4.30, 0);
      buildWindow(groundGroup, -2.6, 2.05, 4.36, 1.35, 1.35, 0);
      buildWindow(groundGroup,  2.6, 2.05, 4.36, 1.35, 1.35, 0);
      buildWindow(groundGroup, -4.36, 2.05, 0, 1.45, 1.35, -Math.PI / 2);
      buildWindow(groundGroup,  4.36, 2.05, 0, 1.45, 1.35,  Math.PI / 2);
      buildWindow(upperGroup, -2.4, 4.95, 4.36, 1.30, 1.25, 0);
      buildWindow(upperGroup,  2.4, 4.95, 4.36, 1.30, 1.25, 0);

      // Steep Snow-Dusted Gabled Roof + Chimney + Marble Eave Flashing
      const rAng = Math.atan2(2.9, 4.75), rLen = Math.hypot(2.9, 4.75) + 0.5;
      addBox(roofGroup, 9.9, 0.22, rLen, roofMat,    0, 7.82,  2.42,  rAng, 0, 0, true);
      addBox(roofGroup, 9.9, 0.22, rLen, roofMat,    0, 7.82, -2.42, -rAng, 0, 0, true);
      addBox(roofGroup, 9.95, 0.09, rLen - 0.2, snowCapMat, 0, 7.95,  2.42,  rAng, 0, 0);
      addBox(roofGroup, 9.95, 0.09, rLen - 0.2, snowCapMat, 0, 7.95, -2.42, -rAng, 0, 0);
      addBox(roofGroup, 10.1, 0.26, 0.30, trimWoodMat, 0, 9.28, 0);
      addBox(roofGroup, 1.15, 3.2, 1.15, stoneMat, -3.5, 8.0, -0.5, 0, 0, 0, true);
      addBox(roofGroup, 1.32, 0.14, 1.32, snowCapMat, -3.5, 9.65, -0.5);
      [4.82, -4.82].forEach((ez) => {
        addBox(roofGroup, 9.95, 0.13, 0.08, marbleMat,   0, 6.38, ez);
        addBox(roofGroup, 10.0, 0.045, 0.12, trimWoodMat, 0, 6.46, ez);
      });

      // High-Gloss Hardwood Floors (Ground + Upper Loft with Stairwell Cutout)
      addBox(groundGroup, 8.24, 0.08, 8.24, floorMat, 0, 0.58, 0);
      floorOnly(addBox(upperGroup, 5.55, 0.16, 8.24, floorMat, -1.34, 3.62, 0));
      floorOnly(addBox(upperGroup, 0.90, 0.16, 8.24, floorMat,  3.67, 3.62, 0));
      floorOnly(addBox(upperGroup, 1.80, 0.16, 2.05, floorMat,  2.32, 3.62,  3.10));
      floorOnly(addBox(upperGroup, 1.80, 0.16, 2.05, floorMat,  2.32, 3.62, -3.10));

      // Center-Metal-Spine Staircase (Zero Side Supports)
      buildCenterSpineStairs(groundGroup, 2.32, 0.62, 3.70, 1.85, -1.95, floorMat);

      // Master Carpentry + 3x Furniture Density
      populateRichHouseInterior(groundGroup, upperGroup, themeIdx, { w: 8.0, d: 8.0, stairX: 2.32 });

      if (themeIdx < 2) {
        const pl = new THREE.PointLight(0xffc078, 12, 14, 1.5);
        pl.position.set(-1.0, 2.7, 0.2);
        groundGroup.add(pl);
        warmPointLights.push({ light: pl, day: 8, sunset: 16, night: 24 });
      }

      return houseRefs(root, groundGroup, upperGroup, roofGroup, themeIdx);
    }

    // --- HOUSE B: OCTAGONAL SAND-BRICK VILLA (DESERT) ---
    function createDesertOctagonVilla(themeIdx) {
      const root = new THREE.Group();
      const groundGroup = new THREE.Group();
      const upperGroup = new THREE.Group();
      const roofGroup = new THREE.Group();
      root.add(groundGroup, upperGroup, roofGroup);
      const floorMat = THEME_MATS[themeIdx].floor;

      const R = 4.95;
      const apothem = R * Math.cos(Math.PI / 8); // ~4.57
      const sideLen = 2 * R * Math.sin(Math.PI / 8); // ~3.79

      addCyl(groundGroup, R, 0.56, sandBrickMat, 0, 0.28, 0, 0, Math.PI / 8, 0, true, true);

      for (let i = 0; i < 8; i++) {
        const ang = i * (Math.PI / 4);
        const wgG = new THREE.Group(); wgG.rotation.y = ang; groundGroup.add(wgG);
        const wgU = new THREE.Group(); wgU.rotation.y = ang; upperGroup.add(wgU);
        const wallZ = apothem - 0.14;

        if (i === 0) {
          addBox(wgG, 1.12, 0.38, 0.08, marbleMat, -1.34, 0.34, apothem + 0.02);
          addBox(wgG, 1.12, 0.38, 0.08, marbleMat,  1.34, 0.34, apothem + 0.02);
          addBox(wgG, 1.18, 3.00, 0.28, sandBrickMat, -1.34, 2.10, wallZ, 0, 0, 0, true);
          addBox(wgG, 1.18, 3.00, 0.28, sandBrickMat,  1.34, 2.10, wallZ, 0, 0, 0, true);
          addBox(wgG, 1.54, 0.62, 0.28, sandBrickMat,  0,    3.28, wallZ, 0, 0, 0, true);
          buildDoorAssembly(wgG, 0, 0.60, wallZ + 0.02, 0);

          addBox(wgU, sideLen + 0.04, 2.85, 0.28, sandBrickMat, 0, 5.02, wallZ, 0, 0, 0, true);
          buildWindow(wgU, 0, 4.95, wallZ + 0.08, 1.35, 1.25, 0);
        } else {
          addBox(wgG, sideLen + 0.06, 0.38, 0.08, marbleMat, 0, 0.34, apothem + 0.02);
          addBox(wgG, sideLen + 0.10, 0.045, 0.12, trimWoodMat, 0, 0.55, apothem + 0.03);
          addBox(wgG, sideLen + 0.04, 3.00, 0.28, sandBrickMat, 0, 2.10, wallZ, 0, 0, 0, true);
          addBox(wgU, sideLen + 0.04, 2.85, 0.28, sandBrickMat, 0, 5.02, wallZ, 0, 0, 0, true);
          if (i % 2 === 1 || i === 4) {
            buildWindow(wgG, 0, 2.05, wallZ + 0.08, 1.25, 1.30, 0);
            buildWindow(wgU, 0, 4.95, wallZ + 0.08, 1.25, 1.20, 0);
          }
        }

        // Projecting Wooden Viga Beams & Parapet Marble Flashing + Trim
        [-0.95, 0, 0.95].forEach((vx) => {
          addCyl(wgU, 0.07, 0.58, trimWoodMat, vx, 6.14, apothem + 0.12, Math.PI / 2, 0, 0);
        });
        addBox(wgU, sideLen + 0.12, 0.13, 0.09, marbleMat,   0, 6.44, apothem + 0.03);
        addBox(wgU, sideLen + 0.16, 0.04, 0.13, trimWoodMat, 0, 6.53, apothem + 0.03);

        // Stepped Crenellated Adobe Parapet
        addBox(roofGroup, sideLen + 0.04, 0.55, 0.28, sandBrickMat, Math.sin(ang) * (apothem - 0.12), 6.76, Math.cos(ang) * (apothem - 0.12), 0, ang, 0, true);
        addBox(roofGroup, 1.05, 0.22, 0.30, sandBrickMat, Math.sin(ang) * (apothem - 0.12), 7.14, Math.cos(ang) * (apothem - 0.12), 0, ang, 0);
      }

      // Corner Pilasters on all 8 Octagon Vertices
      for (let i = 0; i < 8; i++) {
        const cAng = i * (Math.PI / 4) + Math.PI / 8;
        const cx = Math.sin(cAng) * (R - 0.04), cz = Math.cos(cAng) * (R - 0.04);
        addBox(groundGroup, 0.24, 3.04, 0.24, trimWoodMat, cx, 2.08, cz, 0, cAng, 0);
        addBox(upperGroup,  0.24, 2.90, 0.24, trimWoodMat, cx, 5.04, cz, 0, cAng, 0);
      }

      // Stepped Flat Roof + Octagonal Clerestory Skylight Dome
      addCyl(roofGroup, R - 0.06, 0.22, sandBrickMat, 0, 6.46, 0, 0, Math.PI / 8, 0, true, true);
      addCyl(roofGroup, 2.05, 0.78, sandBrickMat, 0, 6.94, 0, 0, Math.PI / 8, 0, true, true);
      addCyl(roofGroup, 1.98, 0.38, glassMat,     0, 6.96, 0, 0, Math.PI / 8, 0, true);
      addCyl(roofGroup, 2.25, 0.48, marbleMat,    0, 7.56, 0, 0, Math.PI / 8, 0, true, true);

      // High-Gloss Hardwood Octagonal Floors + Upper Mezzanine
      addCyl(groundGroup, R - 0.34, 0.08, floorMat, 0, 0.58, 0, 0, Math.PI / 8, 0, true);
      floorOnly(addBox(upperGroup, 4.45, 0.16, 6.95, floorMat, -1.52, 3.62, 0));
      floorOnly(addBox(upperGroup, 2.35, 0.16, 2.15, floorMat,  1.80, 3.62, -2.45));
      floorOnly(addBox(upperGroup, 2.05, 0.16, 2.00, floorMat,  1.70, 3.62,  2.55));

      // Center-Metal-Spine Staircase (Zero Side Supports)
      buildCenterSpineStairs(groundGroup, 1.92, 0.62, 3.70, 1.55, -1.75, floorMat, 11, 1.32);

      // Master Carpentry + 3x Furniture Density
      populateRichHouseInterior(groundGroup, upperGroup, themeIdx, { w: 7.2, d: 7.2, stairX: 1.92 });

      if (themeIdx < 2) {
        const pl = new THREE.PointLight(0xffcf87, 13, 14, 1.5);
        pl.position.set(-1.0, 2.7, 0.2);
        groundGroup.add(pl);
        warmPointLights.push({ light: pl, day: 8, sunset: 16, night: 24 });
      }

      return houseRefs(root, groundGroup, upperGroup, roofGroup, themeIdx);
    }

    // --- HOUSE C: SQUARE-INTO-RECTANGLE SPLIT-WING MANOR (FOREST) ---
    function createForestSplitWingManor(themeIdx) {
      const root = new THREE.Group();
      const groundGroup = new THREE.Group();
      const upperGroup = new THREE.Group();
      const roofGroup = new THREE.Group();
      root.add(groundGroup, upperGroup, roofGroup);
      const floorMat = THEME_MATS[themeIdx].floor;

      const gIn = new THREE.Group(), uIn = new THREE.Group(), rIn = new THREE.Group();
      gIn.position.x = uIn.position.x = rIn.position.x = -1.1;
      groundGroup.add(gIn); upperGroup.add(uIn); roofGroup.add(rIn);

      // Foundation + Marble Water-Table Flashing
      addBox(gIn, 7.6, 0.56, 7.6, mossyStoneMat, -1.0, 0.28, 0.0, 0, 0, 0, true);
      addBox(gIn, 4.6, 0.56, 4.8, mossyStoneMat,  5.0, 0.28, 1.2, 0, 0, 0, true);
      addBox(gIn, 3.05, 0.38, 0.08, marbleMat, -3.25, 0.34,  3.82);
      addBox(gIn, 7.70, 0.38, 0.08, marbleMat,  3.60, 0.34,  3.82);
      addBox(gIn, 7.66, 0.38, 0.08, marbleMat, -1.00, 0.34, -3.82);
      addBox(gIn, 0.08, 0.38, 7.66, marbleMat, -4.82, 0.34,  0.00);
      addBox(gIn, 0.08, 0.38, 4.86, marbleMat,  7.32, 0.34,  1.20);

      // Ground Walls (Square Core + Extended Rectangular Wing)
      addBox(gIn, 3.05, 3.00, 0.22, clapboardMat, -3.27, 2.10,  3.70, 0, 0, 0, true);
      addBox(gIn, 3.05, 3.00, 0.22, clapboardMat,  1.27, 2.10,  3.70, 0, 0, 0, true);
      addBox(gIn, 1.54, 0.62, 0.22, clapboardMat, -1.00, 3.28,  3.70, 0, 0, 0, true);
      addBox(gIn, 4.60, 3.00, 0.22, clapboardMat,  5.00, 2.10,  3.70, 0, 0, 0, true);
      addBox(gIn, 7.60, 3.00, 0.22, clapboardMat, -1.00, 2.10, -3.70, 0, 0, 0, true);
      addBox(gIn, 0.22, 3.00, 7.60, clapboardMat, -4.70, 2.10,  0.00, 0, 0, 0, true);
      addBox(gIn, 0.22, 3.00, 2.40, clapboardMat,  2.70, 2.10, -2.50, 0, 0, 0, true);
      addBox(gIn, 4.60, 3.00, 0.22, clapboardMat,  5.00, 2.10, -1.20, 0, 0, 0, true);
      addBox(gIn, 0.22, 3.00, 4.80, clapboardMat,  7.20, 2.10,  1.20, 0, 0, 0, true);

      // Upper Walls (2nd Story on Square Core)
      addBox(uIn, 7.60, 2.85, 0.22, clapboardMat, -1.00, 5.02,  3.70, 0, 0, 0, true);
      addBox(uIn, 7.60, 2.85, 0.22, clapboardMat, -1.00, 5.02, -3.70, 0, 0, 0, true);
      addBox(uIn, 0.22, 2.85, 7.60, clapboardMat, -4.70, 5.02,  0.00, 0, 0, 0, true);
      addBox(uIn, 0.22, 2.85, 7.60, clapboardMat,  2.70, 5.02,  0.00, 0, 0, 0, true);

      // Corner Pilasters
      [[-4.76, 3.76], [-4.76, -3.76], [2.76, -3.76], [2.76, 3.76]].forEach(([cx, cz]) => {
        addBox(gIn, 0.24, 3.04, 0.24, trimWoodMat, cx, 2.08, cz);
        addBox(uIn, 0.24, 2.90, 0.24, trimWoodMat, cx, 5.04, cz);
      });
      [[7.26, 3.76], [7.26, -1.26]].forEach(([cx, cz]) => {
        addBox(gIn, 0.24, 3.04, 0.24, trimWoodMat, cx, 2.08, cz);
      });

      // Mid-level Belt-Course Marble Flashing + Trim
      addBox(uIn, 7.72, 0.12, 0.08, marbleMat,   -1.0, 3.64, 3.82);
      addBox(uIn, 7.76, 0.04, 0.12, trimWoodMat, -1.0, 3.72, 3.82);

      buildDoorAssembly(gIn, -1.0, 0.60, 3.72, 0);
      buildWindow(gIn, -3.2, 2.05, 3.76, 1.30, 1.35, 0);
      buildWindow(gIn,  1.2, 2.05, 3.76, 1.30, 1.35, 0);
      buildWindow(gIn,  5.0, 2.05, 3.76, 1.85, 1.40, 0);
      buildWindow(gIn,  7.26, 2.05, 1.2, 1.55, 1.35, Math.PI / 2);
      buildWindow(uIn, -2.8, 4.95, 3.76, 1.25, 1.20, 0);
      buildWindow(uIn,  0.8, 4.95, 3.76, 1.25, 1.20, 0);

      // Intersecting Pitched Roofs + Marble Eave Flashing
      const mAng = Math.atan2(2.3, 4.1), mLen = Math.hypot(2.3, 4.1) + 0.42;
      addBox(rIn, 8.3, 0.20, mLen, roofMat, -1.0, 7.55,  2.10,  mAng, 0, 0, true);
      addBox(rIn, 8.3, 0.20, mLen, roofMat, -1.0, 7.55, -2.10, -mAng, 0, 0, true);
      addBox(rIn, 8.4, 0.22, 0.26, trimWoodMat, -1.0, 8.72, 0);

      const wAng = Math.atan2(1.55, 2.75), wLen = Math.hypot(1.55, 2.75) + 0.35;
      addBox(rIn, 5.2, 0.18, wLen, roofMat, 5.05, 4.35,  2.55,  wAng, 0, 0, true);
      addBox(rIn, 5.2, 0.18, wLen, roofMat, 5.05, 4.35, -0.15, -wAng, 0, 0, true);
      addBox(rIn, 5.3, 0.20, 0.22, trimWoodMat, 5.05, 5.15, 1.20);

      [4.15, -4.15].forEach((ez) => {
        addBox(rIn, 8.35, 0.12, 0.08, marbleMat,   -1.0, 6.42, ez);
        addBox(rIn, 8.40, 0.04, 0.11, trimWoodMat, -1.0, 6.50, ez);
      });

      // High-Gloss Hardwood Floors + Upper Loft
      addBox(gIn, 7.28, 0.08, 7.28, floorMat, -1.0, 0.58, 0.0);
      addBox(gIn, 4.56, 0.08, 4.48, floorMat,  4.9, 0.58, 1.2);
      floorOnly(addBox(uIn, 5.38, 0.16, 7.28, floorMat, -1.94, 3.62, 0.0));
      floorOnly(addBox(uIn, 1.78, 0.16, 1.60, floorMat,  1.64, 3.62,  2.84));
      floorOnly(addBox(uIn, 1.78, 0.16, 1.50, floorMat,  1.64, 3.62, -2.89));

      // Center-Metal-Spine Staircase (Zero Side Supports)
      buildCenterSpineStairs(gIn, 1.64, 0.62, 3.70, 1.80, -1.95, floorMat, 11, 1.38);

      // Master Carpentry + 3x Furniture Density (shifted into square core x = -1.0)
      const coreG = new THREE.Group(); coreG.position.x = -1.0; gIn.add(coreG);
      const coreU = new THREE.Group(); coreU.position.x = -1.0; uIn.add(coreU);
      populateRichHouseInterior(coreG, coreU, themeIdx, { w: 7.2, d: 7.2, stairX: 2.64 });

      // Extended Rectangular Sunroom Wing: Banquet Table, Chairs & Potted Plants
      const mats = THEME_MATS[themeIdx];
      addBox(gIn, 3.2, 0.025, 2.8, mats.rug, 5.0, 0.635, 1.2);
      addBox(gIn, 1.45, 0.08, 2.25, lightWoodMat, 5.0, 1.34, 1.2);
      addBox(gIn, 0.18, 0.72, 1.55, trimWoodMat,  5.0, 0.96, 1.2);
      addDiningChair(gIn, 4.05, 0.62, 0.55, Math.PI / 2, mats.upholstery);
      addDiningChair(gIn, 4.05, 0.62, 1.85, Math.PI / 2, mats.upholstery);
      addDiningChair(gIn, 5.95, 0.62, 0.55, -Math.PI / 2, mats.upholstery);
      addDiningChair(gIn, 5.95, 0.62, 1.85, -Math.PI / 2, mats.upholstery);
      addPottedPlant(gIn, 6.65, 0.62, 2.95, 1.1);
      addPottedPlant(gIn, 6.65, 0.62, -0.55, 1.1);

      if (themeIdx < 2) {
        const pl = new THREE.PointLight(0xffe8b8, 13, 15, 1.5);
        pl.position.set(-1.0, 2.7, 0.2);
        gIn.add(pl);
        warmPointLights.push({ light: pl, day: 8, sunset: 16, night: 24 });
      }

      return houseRefs(root, groundGroup, upperGroup, roofGroup, themeIdx);
    }

    // =========================================================================
    // 8. OPEN-GATED PERIMETER WALLS, GATEHOUSES & TOWN PROPS
    // =========================================================================
    function buildOpenGatedPerimeter(parent, theme) {
      const half = 33, wallH = 5.4, wallT = 1.6;
      const wallMat = theme === 'winter' ? logBarkMat : theme === 'desert' ? sandBrickMat : mossyStoneMat;
      const towerMat = theme === 'winter' ? stoneMat : theme === 'desert' ? sandBrickMat : mossyStoneMat;
      const bannerColor = theme === 'winter' ? 0x1d4ed8 : theme === 'desert' ? 0xb45309 : 0x15803d;
      const bannerMat = new THREE.MeshStandardMaterial({ color: bannerColor, roughness: 0.85, side: THREE.DoubleSide, flatShading: true });

      addBox(parent, wallT, wallH, half * 2, wallMat, -half, wallH / 2, 0, 0, 0, 0, true);
      addBox(parent, wallT, wallH, half * 2, wallMat,  half, wallH / 2, 0, 0, 0, 0, true);
      addBox(parent, half - 6, wallH, wallT, wallMat, -(half + 6) / 2, wallH / 2, half, 0, 0, 0, true);
      addBox(parent, half - 6, wallH, wallT, wallMat,  (half + 6) / 2, wallH / 2, half, 0, 0, 0, true);
      addBox(parent, half - 4, wallH, wallT, wallMat, -(half + 4) / 2, wallH / 2, -half, 0, 0, 0, true);
      addBox(parent, half - 4, wallH, wallT, wallMat,  (half + 4) / 2, wallH / 2, -half, 0, 0, 0, true);
      addBox(parent, 8.6, 1.4, wallT + 0.3, towerMat, 0, wallH - 0.5, -half, 0, 0, 0, true);

      // 4 Corner Watchtowers
      [[-half, -half], [half, -half], [-half, half], [half, half]].forEach(([tx, tz]) => {
        if (theme === 'desert') {
          addCyl(parent, 3.1, 9.2, towerMat, tx, 4.6, tz, 0, 0, 0, true, true);
          addCyl(parent, 3.3, 0.5, marbleMat, tx, 9.2, tz, 0, 0, 0, true);
        } else {
          addBox(parent, 5.2, 8.4, 5.2, towerMat, tx, 4.2, tz, 0, 0, 0, true);
          const cap = new THREE.Mesh(UNIT_CONE4, theme === 'winter' ? snowCapMat : roofMat);
          cap.scale.set(4.2, 3.6, 4.2); cap.position.set(tx, 10.1, tz); cap.rotation.y = Math.PI / 4; cap.castShadow = true;
          parent.add(cap);
        }
      });

      // GRAND OPEN MAIN GATEHOUSE (South Entrance z = +33)
      const gh = new THREE.Group(); gh.position.set(0, 0, half); parent.add(gh);
      [-6.8, 6.8].forEach((gx) => {
        if (theme === 'desert') {
          addCyl(gh, 2.6, 9.8, towerMat, gx, 4.9, 0, 0, 0, 0, true, true);
          addCyl(gh, 2.75, 0.45, marbleMat, gx, 9.8, 0, 0, 0, 0, true);
        } else {
          addBox(gh, 4.4, 9.2, 4.6, towerMat, gx, 4.6, 0, 0, 0, 0, true);
          const gCap = new THREE.Mesh(UNIT_CONE4, theme === 'winter' ? snowCapMat : roofMat);
          gCap.scale.set(3.5, 3.2, 3.5); gCap.position.set(gx, 10.7, 0); gCap.rotation.y = Math.PI / 4; gCap.castShadow = true;
          gh.add(gCap);
        }
        addBox(gh, 1.1, 3.2, 0.08, bannerMat, gx, 6.2, 2.42);
        addCyl(gh, 0.48, 1.35, darkSteelMat, gx * 0.72, 0.68, 3.1);
        addCyl(gh, 0.36, 0.55, fireEmissiveMat, gx * 0.72, 1.55, 3.1);
        const bl = new THREE.PointLight(0xff8c38, 16, 18, 1.5);
        bl.position.set(gx * 0.72, 2.4, 3.2); gh.add(bl);
        warmPointLights.push({ light: bl, day: 10, sunset: 24, night: 36 });
      });

      addBox(gh, 11.2, 2.2, 3.4, towerMat, 0, 7.5, 0, 0, 0, 0, true);
      addBox(gh, 11.4, 0.22, 3.6, marbleMat, 0, 6.38, 0);
      addBox(gh, 11.6, 0.12, 3.7, trimWoodMat, 0, 6.25, 0);

      // Heavy Double Gate Doors SWUNG WIDE OPEN Inward
      [-4.6, 4.6].forEach((side) => {
        const s = Math.sign(side);
        const gateDoor = new THREE.Group();
        gateDoor.position.set(side, 0, -0.4);
        gateDoor.rotation.y = s * 1.18;
        gh.add(gateDoor);
        addBox(gateDoor, 3.8, 5.6, 0.28, trimWoodMat, -s * 1.9, 2.8, 0, 0, 0, 0, true);
        addBox(gateDoor, 3.8, 0.16, 0.34, darkSteelMat, -s * 1.9, 1.6, 0);
        addBox(gateDoor, 3.8, 0.16, 0.34, darkSteelMat, -s * 1.9, 4.2, 0);
        // Permanently open gate leaves are decorative; gate towers and perimeter walls stay solid.
        gateDoor.traverse(o=>{if(o.isMesh)o.userData.walkThrough=true;});
      });
    }

    function addStreetLantern(parent, x, z, addLight = false) {
      addCyl(parent, 0.10, 3.8, trimWoodMat, x, 1.9, z);
      addBox(parent, 0.85, 0.10, 0.10, trimWoodMat, x + (x < 0 ? 0.38 : -0.38), 3.65, z);
      addBox(parent, 0.32, 0.44, 0.32, lampGlowMat, x + (x < 0 ? 0.72 : -0.72), 3.35, z);
      if (addLight) {
        const l = new THREE.PointLight(0xffb454, 12, 16, 1.5);
        l.position.set(x + (x < 0 ? 0.72 : -0.72), 3.2, z); parent.add(l);
        warmPointLights.push({ light: l, day: 5, sunset: 16, night: 26 });
      }
    }

    function addPineTree(parent, x, z, snowy = false, scale = 1.0) {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(scale); parent.add(g);
      addCyl(g, 0.30, 2.2, trimWoodMat, 0, 1.1, 0);
      const leafM = snowy ? new THREE.MeshStandardMaterial({ color: 0x1e4d3b, roughness: 0.88, flatShading: true }) : plantMat;
      [2.6, 4.1, 5.5].forEach((ly, i) => {
        const rad = 2.1 - i * 0.48;
        const c = new THREE.Mesh(UNIT_CONE4, leafM);
        c.scale.set(rad, 2.3, rad); c.position.y = ly; c.castShadow = true; g.add(c);
        if (snowy) {
          const sc = new THREE.Mesh(UNIT_CONE4, snowCapMat);
          sc.scale.set(rad * 0.75, 0.8, rad * 0.75); sc.position.y = ly + 0.72; g.add(sc);
        }
      });
    }

    function addPalmTree(parent, x, z, scale = 1.0) {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(scale); parent.add(g);
      addCyl(g, 0.28, 5.6, logBarkMat, 0, 2.8, 0, 0.08, 0, 0.05);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        addBox(g, 0.45, 0.10, 2.6, plantMat, Math.sin(a) * 1.15, 5.4, Math.cos(a) * 1.15, 0.35, a, 0);
      }
    }

    // =========================================================================
    // 9. BUILD ALL THREE OPEN-GATED TOWNS (6 UNIQUE HOUSES PER TOWN)
    // =========================================================================
    const HOUSE_SLOTS = [
      { x: -17.5, z:  12.5, rotY:  Math.PI * 0.32 }, // #1 Hearthkeeper
      { x:  17.5, z:  12.5, rotY: -Math.PI * 0.32 }, // #2 Carpenter
      { x: -19.5, z:  -3.5, rotY:  Math.PI * 0.50 }, // #3 Culinary
      { x:  19.5, z:  -3.5, rotY: -Math.PI * 0.50 }, // #4 Weaver
      { x: -15.5, z: -18.5, rotY:  Math.PI * 0.16 }, // #5 Scholar
      { x:  15.5, z: -18.5, rotY: -Math.PI * 0.16 }  // #6 Botanist
    ];

    const towns = {};
    const particleSystems = {};

    function createAmbientParticles(parent, colorHex, count) {
      const pos = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        pos[i * 3] = (Math.random() - 0.5) * 68;
        pos[i * 3 + 1] = 1 + Math.random() * 24;
        pos[i * 3 + 2] = (Math.random() - 0.5) * 68;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: colorHex, size: 0.24, transparent: true, opacity: 0.8 }));
      parent.add(pts);
      return pts;
    }

    function buildWinterTown() {
      const g = new THREE.Group();
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(...groundSizes.winter), new THREE.MeshStandardMaterial({ map: createGroundTexture('#dce8f4', '#eef5fc', '#c5d7e8'), roughness: 0.9 }));
      ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; g.add(ground);

      addBox(g, 8.0, 0.08, 72, stoneMat, 0, 0.04, 0);
      addCyl(g, 9.6, 0.10, stoneMat, 0, 0.05, -2, 0, 0, 0, true);
      addCyl(g, 2.5, 0.95, stoneMat, 0, 0.48, -2, 0, 0, 0, true, true);
      addCyl(g, 1.35, 0.85, fireEmissiveMat, 0, 1.05, -2);
      const pl = new THREE.PointLight(0xff8c38, 22, 24, 1.5); pl.position.set(0, 2.6, -2); g.add(pl);
      warmPointLights.push({ light: pl, day: 12, sunset: 26, night: 42 });

      buildOpenGatedPerimeter(g, 'winter');

      HOUSE_SLOTS.forEach((s, idx) => {
        const h = createWinterLogCabin(idx);
        h.root.position.set(s.x, 0, s.z); h.root.rotation.y = s.rotY;
        g.add(h.root);
        allHouseRefs.winter.push(h);
      });

      [-5.2, 5.2].forEach((lx) => [22, 8, -14].forEach((lz, i) => addStreetLantern(g, lx, lz, i === 1)));
      [[-27, 24], [27, 24], [-28, -26], [28, -26], [-18, 42], [18, 42]].forEach(([tx, tz]) => addPineTree(g, tx, tz, true, 1.2));
      particleSystems.winter = createAmbientParticles(g, 0xffffff, 220);
      return g;
    }

    function buildDesertTown() {
      const g = new THREE.Group();
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(...groundSizes.desert), new THREE.MeshStandardMaterial({ map: createGroundTexture('#d4a872', '#e2be8a', '#be8e58'), roughness: 0.92 }));
      ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; g.add(ground);

      addBox(g, 8.2, 0.08, 72, sandBrickMat, 0, 0.04, 0);
      addCyl(g, 10.0, 0.12, sandBrickMat, 0, 0.06, -2, 0, Math.PI / 8, 0, true);
      const waterM = new THREE.MeshStandardMaterial({ color: 0x06b6d4, emissive: 0x0891b2, emissiveIntensity: 0.35, roughness: 0.12 });
      addCyl(g, 3.5, 0.75, marbleMat, 0, 0.38, -2, 0, 0, 0, true, true);
      addCyl(g, 2.9, 0.15, waterM,    0, 0.72, -2, 0, 0, 0, true);
      addCyl(g, 1.5, 1.4, marbleMat,  0, 1.15, -2, 0, 0, 0, true, true);
      addCyl(g, 1.1, 0.12, waterM,    0, 1.85, -2, 0, 0, 0, true);

      buildOpenGatedPerimeter(g, 'desert');

      HOUSE_SLOTS.forEach((s, idx) => {
        const h = createDesertOctagonVilla(idx);
        h.root.position.set(s.x, 0, s.z); h.root.rotation.y = s.rotY;
        g.add(h.root);
        allHouseRefs.desert.push(h);
      });

      [-5.2, 5.2].forEach((lx) => [22, 8, -14].forEach((lz, i) => addStreetLantern(g, lx, lz, i === 1)));
      [[-27, 24], [27, 24], [-27, -25], [27, -25], [-16, 41], [16, 41]].forEach(([tx, tz]) => addPalmTree(g, tx, tz, 1.1));
      particleSystems.desert = createAmbientParticles(g, 0xf6d38b, 150);
      return g;
    }

    function buildForestTown() {
      const g = new THREE.Group();
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(...groundSizes.forest), new THREE.MeshStandardMaterial({ map: createGroundTexture('#2e4a2b', '#3a5c34', '#223820'), roughness: 0.94 }));
      ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; g.add(ground);

      addBox(g, 8.0, 0.08, 72, mossyStoneMat, 0, 0.04, 0);
      addCyl(g, 9.8, 0.12, mossyStoneMat, 0, 0.06, -2, 0, 0, 0, true);
      addCyl(g, 3.4, 0.65, mossyStoneMat, 0, 0.32, -2, 0, 0, 0, true, true);
      addCyl(g, 1.1, 5.2, logBarkMat, 0, 2.9, -2, 0, 0, 0, false, true);
      [[0, 6.4, -2, 3.2], [-2.1, 5.6, -1.2, 2.1], [2.1, 5.5, -2.8, 2.2]].forEach(([cx, cy, cz, cr]) => {
        const m = new THREE.Mesh(UNIT_SPHERE, plantMat);
        m.scale.setScalar(cr); m.position.set(cx, cy, cz); m.castShadow = true; g.add(m);
      });
      const pl = new THREE.PointLight(0x86efac, 14, 20, 1.5); pl.position.set(0, 3.2, -2); g.add(pl);
      warmPointLights.push({ light: pl, day: 6, sunset: 16, night: 26 });

      buildOpenGatedPerimeter(g, 'forest');

      HOUSE_SLOTS.forEach((s, idx) => {
        const h = createForestSplitWingManor(idx);
        h.root.position.set(s.x, 0, s.z); h.root.rotation.y = s.rotY;
        g.add(h.root);
        allHouseRefs.forest.push(h);
      });

      [-5.2, 5.2].forEach((lx) => [22, 8, -14].forEach((lz, i) => addStreetLantern(g, lx, lz, i === 1)));
      [[-28, 24], [28, 24], [-28, -26], [28, -26], [-18, 42], [18, 42]].forEach(([tx, tz]) => addPineTree(g, tx, tz, false, 1.25));
      particleSystems.forest = createAmbientParticles(g, 0xa7f3d0, 140);
      return g;
    }
  towns.winter = buildWinterTown();
  towns.desert = buildDesertTown();
  towns.forest = buildForestTown();
  towns.winter.name = "Frostgate Timber Town";
  towns.desert.name = "Sirocco Oasis Citadel";
  towns.forest.name = "Sylvan Hollow Sanctuary";
  for (const [theme, town] of Object.entries(towns)) {
    town.userData = { ...town.userData, territoryTown: theme, source: "owner-town-design" };
  }
  // The standalone showcase animates the house doors open on its first frame.
  // Apply that same initial pose in the game, which has no showcase animation loop.
  allDoorPivots.forEach((pivot) => { pivot.rotation.y = 1.85; });
  // Not enumerable (the towns are iterated by theme): each town's six houses, and a builder for a house of the
  // town's own design on a plot a player has bought (towns/townPlots.mjs).
  Object.defineProperty(towns, 'houses', { value: allHouseRefs });
  Object.defineProperty(towns, 'houseThemes', { value: HOUSE_THEMES.map((t) => ({ id: t.id, name: t.name, stain: t.stain })) });
  Object.defineProperty(towns, 'buildHouse', {
    value(theme, themeIdx) {
      const make = theme === 'winter' ? createWinterLogCabin : theme === 'desert' ? createDesertOctagonVilla : createForestSplitWingManor;
      const before = warmPointLights.length;
      const h = make(((themeIdx % 6) + 6) % 6);
      // A house built in play adds no light: the atlas keeps a fixed pool of lights (no shader recompiles).
      warmPointLights.splice(before);
      const lights = [];
      h.root.traverse((o) => { if (o.isLight) lights.push(o); });
      lights.forEach((l) => l.parent.remove(l));
      h.root.traverse((o) => { if (o.userData?.townDoor) o.children.forEach((c) => { if (c.isGroup) c.rotation.y = 1.85; }); });
      return h;
    },
  });
  return towns;
}
