import * as THREE from 'three';

// Adapted from owner-supplied aether_wing_paraglider_3d_viewer.html (2026-12-03).
// Visual-only: no viewer renderer, camera, UI, external imports or flight physics.
    const FABRIC_THEMES = {
      hylian: {
        name: 'Hylian Royal',
        baseHex: '#152b57',
        accentHex: '#1f3f7d',
        goldHex: '#d4af37',
        runeHex: '#22d3ee',
        crystalHex: 0x22d3ee,
        ribbonHex: 0x1d4ed8
      },
      sheikah: {
        name: 'Ancient Sheikah',
        baseHex: '#111622',
        accentHex: '#1c2538',
        goldHex: '#b89758',
        runeHex: '#38bdf8',
        crystalHex: 0x38bdf8,
        ribbonHex: 0x0f172a
      },
      kokiri: {
        name: 'Kokiri Emerald',
        baseHex: '#0d4232',
        accentHex: '#16614a',
        goldHex: '#e2be5b',
        runeHex: '#5eead4',
        crystalHex: 0x5eead4,
        ribbonHex: 0x059669
      },
      ember: {
        name: 'Ember Crest',
        baseHex: '#6b181f',
        accentHex: '#8f242c',
        goldHex: '#eab308',
        runeHex: '#fb923c',
        crystalHex: 0xfb923c,
        ribbonHex: 0x991b1b
      }
    };
    function createWoodTexture() {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 512;
      const ctx = canvas.getContext('2d');

      ctx.fillStyle = '#3b2416';
      ctx.fillRect(0, 0, 512, 512);

      // Layered organic wood grain streaks
      for (let i = 0; i < 240; i++) {
        const y = Math.random() * 512;
        const h = 1 + Math.random() * 4;
        const shade = Math.floor(28 + Math.random() * 35);
        ctx.fillStyle = `rgba(${shade + 22}, ${shade + 6}, ${shade - 8}, ${0.18 + Math.random() * 0.25})`;
        ctx.fillRect(0, y, 512, h);
      }

      // Subtle carved dark grooves
      ctx.strokeStyle = 'rgba(20, 10, 5, 0.35)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 36; i++) {
        ctx.beginPath();
        const yBase = (i / 36) * 512;
        ctx.moveTo(0, yBase);
        for (let x = 0; x <= 512; x += 32) {
          ctx.lineTo(x, yBase + Math.sin(x * 0.02 + i) * 3.5);
        }
        ctx.stroke();
      }

      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    }

    function createCanopyTextures(themeKey) {
      const theme = FABRIC_THEMES[themeKey];
      const backingSize = 512;
      const size = 1024;

      // Diffuse Canvas
      const diffCanvas = document.createElement('canvas');
      diffCanvas.width = backingSize;
      diffCanvas.height = backingSize;
      const ctx = diffCanvas.getContext('2d');

      // Emissive Canvas (Ancient Runes)
      const emCanvas = document.createElement('canvas');
      emCanvas.width = backingSize;
      emCanvas.height = backingSize;
      const ectx = emCanvas.getContext('2d');
      ectx.fillStyle = '#000000';
      ectx.fillRect(0, 0, backingSize, backingSize);

      // Base gradient fabric
      ctx.scale(0.5, 0.5);
      ectx.scale(0.5, 0.5);
      // Original art uses a 1024-unit canvas; retain its design on a 512px texture.
      const grad = ctx.createLinearGradient(0, 0, size, size);
      grad.addColorStop(0, theme.baseHex);
      grad.addColorStop(0.55, theme.accentHex);
      grad.addColorStop(1, theme.baseHex);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);

      // Woven linen crosshatch pattern
      ctx.strokeStyle = 'rgba(255,255,255,0.035)';
      ctx.lineWidth = 1;
      for (let i = 0; i < size; i += 6) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, size);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(size, i);
        ctx.stroke();
      }

      // Subtle diamond brocade weave
      ctx.strokeStyle = 'rgba(255,255,255,0.04)';
      ctx.lineWidth = 1.5;
      for (let x = -size; x < size * 2; x += 48) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + size, size);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x, size);
        ctx.lineTo(x + size, 0);
        ctx.stroke();
      }

      // Gold Filigree Borders along leading edge (top v=0) & trailing edge (bottom v=1)
      ctx.strokeStyle = theme.goldHex;
      ctx.lineWidth = 14;
      ctx.strokeRect(24, 24, size - 48, size - 48);

      ctx.lineWidth = 4;
      ctx.strokeRect(46, 46, size - 92, size - 92);

      // Decorative gold chevrons along the trailing edge
      ctx.fillStyle = theme.goldHex;
      for (let x = 64; x < size - 64; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, size - 54);
        ctx.lineTo(x + 24, size - 88);
        ctx.lineTo(x + 48, size - 54);
        ctx.closePath();
        ctx.fill();
      }

      // Sacred Geometric Winged-Crest Emblem in center of wing
      ctx.save();
      ctx.translate(size * 0.48, size * 0.48);
      ctx.strokeStyle = theme.goldHex;
      ctx.fillStyle = theme.goldHex;
      ctx.lineWidth = 8;

      // Stylized loftwing-inspired geometric feathers
      for (let i = 0; i < 4; i++) {
        ctx.save();
        ctx.rotate(-0.35 + i * 0.22);
        ctx.beginPath();
        ctx.moveTo(-40, 0);
        ctx.quadraticCurveTo(80, -110, 240 - i * 28, -35 + i * 18);
        ctx.quadraticCurveTo(100, 10, -40, 18);
        ctx.closePath();
        ctx.globalAlpha = 0.85 - i * 0.12;
        ctx.fill();
        ctx.restore();
      }

      // Sacred triad triangles
      ctx.globalAlpha = 0.95;
      const drawTri = (cx, cy, r) => {
        ctx.beginPath();
        ctx.moveTo(cx, cy - r);
        ctx.lineTo(cx + r * 0.866, cy + r * 0.5);
        ctx.lineTo(cx - r * 0.866, cy + r * 0.5);
        ctx.closePath();
        ctx.fill();
      };
      drawTri(-105, -24, 34);
      drawTri(-136, 30, 34);
      drawTri(-74, 30, 34);
      ctx.restore();

      // Glowing Ancient Runes (drawn on both diffuse subtly and strongly on emissive)
      const drawRunes = (targetCtx, color, glowBlur) => {
        targetCtx.save();
        targetCtx.strokeStyle = color;
        targetCtx.fillStyle = color;
        targetCtx.lineWidth = themeKey === 'sheikah' ? 7 : 5;
        targetCtx.shadowColor = color;
        targetCtx.shadowBlur = glowBlur;

        // Concentric Sheikah / Aether rune circles
        const cx = size * 0.52;
        const cy = size * 0.50;
        targetCtx.beginPath();
        targetCtx.arc(cx, cy, 210, 0, Math.PI * 2);
        targetCtx.stroke();

        targetCtx.setLineDash([28, 16]);
        targetCtx.beginPath();
        targetCtx.arc(cx, cy, 245, 0, Math.PI * 2);
        targetCtx.stroke();
        targetCtx.setLineDash([]);

        // Circuit / Rune lines radiating toward wingtip
        for (let i = 0; i < 6; i++) {
          const y = 160 + i * 135;
          targetCtx.beginPath();
          targetCtx.moveTo(85, y);
          targetCtx.lineTo(230 + (i % 2) * 55, y);
          targetCtx.lineTo(275 + (i % 2) * 55, y + (i % 2 === 0 ? 35 : -35));
          targetCtx.lineTo(size - 95, y + (i % 2 === 0 ? 35 : -35));
          targetCtx.stroke();

          // Rune node dot
          targetCtx.beginPath();
          targetCtx.arc(size - 95, y + (i % 2 === 0 ? 35 : -35), 9, 0, Math.PI * 2);
          targetCtx.fill();
        }
        targetCtx.restore();
      };

      drawRunes(ctx, theme.runeHex, 6);
      drawRunes(ectx, theme.runeHex, 18);

      const map = new THREE.CanvasTexture(diffCanvas);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 1;

      const emissiveMap = new THREE.CanvasTexture(emCanvas);
      emissiveMap.colorSpace = THREE.SRGBColorSpace;
      emissiveMap.anisotropy = 1;

      return { map, emissiveMap };
    }

export function createAetherWingVisual({ fabricTheme = 'hylian' } = {}) {
    const state = { fabricTheme: Object.hasOwn(FABRIC_THEMES, fabricTheme) ? fabricTheme : 'hylian' };
    const woodTex = createWoodTexture();
    const woodMat = new THREE.MeshStandardMaterial({
      map: woodTex,
      roughness: 0.62,
      metalness: 0.08
    });

    const leatherMat = new THREE.MeshStandardMaterial({
      color: 0x3a1f14,
      roughness: 0.82,
      metalness: 0.05
    });

    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xd9b355,
      roughness: 0.28,
      metalness: 0.88
    });

    const cableMat = new THREE.MeshStandardMaterial({
      color: 0xc2b280,
      roughness: 0.85,
      metalness: 0.1
    });

    const currentCanopyTextures = createCanopyTextures(state.fabricTheme);
    const canopyMat = new THREE.MeshStandardMaterial({
      map: currentCanopyTextures.map,
      emissiveMap: currentCanopyTextures.emissiveMap,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.65,
      roughness: 0.72,
      metalness: 0.08,
      side: THREE.DoubleSide
    });

    const ribbonMat = new THREE.MeshStandardMaterial({
      color: FABRIC_THEMES[state.fabricTheme].ribbonHex,
      emissive: new THREE.Color(FABRIC_THEMES[state.fabricTheme].runeHex),
      emissiveIntensity: 0.18,
      roughness: 0.6,
      side: THREE.DoubleSide
    });

    const crystalMat = new THREE.MeshStandardMaterial({
      color: FABRIC_THEMES[state.fabricTheme].crystalHex,
      emissive: new THREE.Color(FABRIC_THEMES[state.fabricTheme].crystalHex),
      emissiveIntensity: 1.4,
      roughness: 0.1,
      metalness: 0.1
    });

    // =========================================================================
    // 5. BUILD THE AETHER-WING PARAGLIDER MODEL
    // =========================================================================
    const gliderRoot = new THREE.Group();
    

    // 5A. Central Spine, Relic Housing, Crystal & Handgrips
    const centralGroup = new THREE.Group();
    gliderRoot.add(centralGroup);

    // Sculpted central spine along Z (front = -Z, back = +Z)
    const spineCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.25, -1.25),
      new THREE.Vector3(0, 0.42, -0.45),
      new THREE.Vector3(0, 0.45, 0.35),
      new THREE.Vector3(0, 0.28, 1.35)
    ]);
    const spineGeo = new THREE.TubeGeometry(spineCurve, 12, 0.055, 5, false);
    const spineMesh = new THREE.Mesh(spineGeo, woodMat);
    spineMesh.castShadow = true;
    centralGroup.add(spineMesh);

    // Gold binding rings along the central spine
    [0.08, 0.35, 0.65, 0.92].forEach((t) => {
      const pt = spineCurve.getPoint(t);
      const tan = spineCurve.getTangent(t);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.014, 4, 10), goldMat);
      ring.position.copy(pt);
      ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tan);
      centralGroup.add(ring);
    });

    // Forward carved beak finial
    const noseFinial = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.28, 8), goldMat);
    noseFinial.position.set(0, 0.22, -1.38);
    noseFinial.rotation.x = -Math.PI * 0.56;
    centralGroup.add(noseFinial);

    // Central Ancient Relic Housing at apex
    const relicGroup = new THREE.Group();
    relicGroup.position.set(0, 0.56, -0.15);
    centralGroup.add(relicGroup);

    const relicBase = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.09, 8), goldMat);
    relicBase.position.y = -0.11;
    relicGroup.add(relicBase);

    // Rotating Gold Gimbal Ring
    const gimbalOuter = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.016, 5, 14), goldMat);
    relicGroup.add(gimbalOuter);

    const gimbalInner = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.011, 5, 12), goldMat);
    gimbalInner.rotation.x = Math.PI / 2;
    relicGroup.add(gimbalInner);

    // Levitating Bioluminescent Cyan Crystal
    const crystalMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), crystalMat);
    crystalMesh.scale.set(0.85, 1.35, 0.85);
    relicGroup.add(crystalMesh);

    // No per-player lights: emissive crystal uses the world's existing lighting.

    // Tail Stabilizer Fin (wood spar + cloth fin)
    const tailShape = new THREE.Shape();
    tailShape.moveTo(0, 0);
    tailShape.quadraticCurveTo(0.45, 0.12, 0.72, 0.65);
    tailShape.quadraticCurveTo(0.25, 0.45, 0, 0.62);
    tailShape.quadraticCurveTo(-0.25, 0.45, -0.72, 0.65);
    tailShape.quadraticCurveTo(-0.45, 0.12, 0, 0);
    const tailGeo = new THREE.ShapeGeometry(tailShape, 16);
    tailGeo.rotateX(Math.PI / 2);
    const tailFin = new THREE.Mesh(tailGeo, canopyMat);
    tailFin.position.set(0, 0.30, 1.05);
    tailFin.castShadow = true;
    centralGroup.add(tailFin);

    // Suspended Ergonomic Handgrips & Support Struts
    const gripGroup = new THREE.Group();
    gripGroup.position.set(0, -0.82, -0.05);
    centralGroup.add(gripGroup);

    // Horizontal crossbar
    const gripBar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.28, 6), woodMat);
    gripBar.rotation.z = Math.PI / 2;
    gripGroup.add(gripBar);

    // Leather-wrapped left & right handgrips with gold endcaps
    [-0.44, 0.44].forEach((xPos) => {
      const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.34, 6), leatherMat);
      wrap.rotation.z = Math.PI / 2;
      wrap.position.x = xPos;
      gripGroup.add(wrap);

      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.046, 6, 4), goldMat);
      cap.position.x = xPos + Math.sign(xPos) * 0.21;
      gripGroup.add(cap);
    });

    // Angled wooden support struts from spine to grip bar
    const strutCoords = [
      [new THREE.Vector3(0, 0.38, -0.35), new THREE.Vector3(-0.34, -0.82, -0.05)],
      [new THREE.Vector3(0, 0.38, -0.35), new THREE.Vector3(0.34, -0.82, -0.05)],
      [new THREE.Vector3(0, 0.40, 0.25), new THREE.Vector3(-0.34, -0.82, -0.05)],
      [new THREE.Vector3(0, 0.40, 0.25), new THREE.Vector3(0.34, -0.82, -0.05)]
    ];
    strutCoords.forEach(([p1, p2]) => {
      const curve = new THREE.LineCurve3(p1, p2);
      const strut = new THREE.Mesh(new THREE.TubeGeometry(curve, 1, 0.022, 4, false), woodMat);
      centralGroup.add(strut);
    });

    // 5B. Procedural Curved Wing Builder (Left & Right Mirrored Groups)
    const clothMeshes = []; // Stores { geometry, restPos, side } for real-time cloth simulation
    const dynamicRibbons = []; // Stores hanging silk ribbons for sine-wave wind physics
    const dynamicCables = [];  // Tension cables updated when folding

    function buildWing(side) {
      // side = -1 (Left) or +1 (Right)
      const wingGroup = new THREE.Group();
      wingGroup.position.set(0, 0.40, -0.15);
      gliderRoot.add(wingGroup);

      // Sweeping Leading-Edge Wooden Spar
      const sparPoints = [
        new THREE.Vector3(0, 0.02, -0.82),
        new THREE.Vector3(side * 1.05, 0.22, -0.68),
        new THREE.Vector3(side * 2.25, 0.14, -0.20),
        new THREE.Vector3(side * 3.18, -0.16, 0.42)
      ];
      const sparCurve = new THREE.CatmullRomCurve3(sparPoints);
      const sparMesh = new THREE.Mesh(new THREE.TubeGeometry(sparCurve, 14, 0.042, 5, false), woodMat);
      sparMesh.castShadow = true;
      wingGroup.add(sparMesh);

      // Gold Binding Rings along wing spar
      [0.2, 0.48, 0.76].forEach((t) => {
        const pt = sparCurve.getPoint(t);
        const tan = sparCurve.getTangent(t);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.011, 4, 10), goldMat);
        ring.position.copy(pt);
        ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tan);
        wingGroup.add(ring);
      });

      // Carved Gold Wingtip Finial
      const tipPos = sparCurve.getPoint(1);
      const tipTan = sparCurve.getTangent(1);
      const finial = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.34, 8), goldMat);
      finial.position.copy(tipPos).addScaledVector(tipTan, 0.14);
      finial.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tipTan);
      wingGroup.add(finial);

      // Subdivided High-Res Wing Canopy BufferGeometry
      const segU = 12; // Spanwise (0 = root, 1 = wingtip)
      const segV = 6; // Chordwise (0 = leading edge, 1 = trailing edge)
      const geo = new THREE.BufferGeometry();
      const positions = [];
      const uvs = [];
      const indices = [];

      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU;
        const leadPt = sparCurve.getPoint(u);

        // Chord length tapers toward tip, with avian scalloped trailing edge
        const baseChord = 1.65 * (1.0 - 0.58 * Math.pow(u, 1.35));
        const scallop = Math.sin(u * Math.PI * 3.0) * 0.14 * (1 - u * 0.4);
        const chord = baseChord + scallop;

        for (let iv = 0; iv <= segV; iv++) {
          const v = iv / segV;
          const x = leadPt.x;
          const z = leadPt.z + v * chord;
          // Aerodynamic airfoil camber + slight downward droop at trailing edge
          const camber = Math.sin(v * Math.PI) * 0.16 * (1 - u * 0.45);
          const droop = -v * v * 0.12;
          const y = leadPt.y + camber + droop;

          positions.push(x, y, z);
          uvs.push(u, v);
        }
      }

      for (let iu = 0; iu < segU; iu++) {
        for (let iv = 0; iv < segV; iv++) {
          const a = iu * (segV + 1) + iv;
          const b = (iu + 1) * (segV + 1) + iv;
          const c = (iu + 1) * (segV + 1) + (iv + 1);
          const d = iu * (segV + 1) + (iv + 1);
          if (side === 1) {
            indices.push(a, b, d, b, c, d);
          } else {
            indices.push(a, d, b, b, d, c);
          }
        }
      }

      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();

      const restPos = new Float32Array(positions);
      clothMeshes.push({ geometry: geo, restPos, side, segU, segV });

      const canopyMesh = new THREE.Mesh(geo, canopyMat);
      canopyMesh.castShadow = true;
      canopyMesh.receiveShadow = true;
      wingGroup.add(canopyMesh);

      // Visible Curved Wooden Structural Ribs underneath the canopy
      [0.24, 0.52, 0.78].forEach((uRib) => {
        const leadPt = sparCurve.getPoint(uRib);
        const baseChord = 1.65 * (1.0 - 0.58 * Math.pow(uRib, 1.35));
        const scallop = Math.sin(uRib * Math.PI * 3.0) * 0.14 * (1 - uRib * 0.4);
        const chord = baseChord + scallop;

        const ribPts = [];
        for (let k = 0; k <= 6; k++) {
          const v = k / 6;
          const camber = Math.sin(v * Math.PI) * 0.15 * (1 - uRib * 0.45) - 0.025;
          const droop = -v * v * 0.12;
          ribPts.push(new THREE.Vector3(leadPt.x, leadPt.y + camber + droop, leadPt.z + v * chord));
        }
        const ribCurve = new THREE.CatmullRomCurve3(ribPts);
        const ribMesh = new THREE.Mesh(new THREE.TubeGeometry(ribCurve, 5, 0.016, 4, false), woodMat);
        wingGroup.add(ribMesh);
      });

      // Flowing Silk Ribbon hanging from trailing wingtip
      const ribbonGeo = new THREE.PlaneGeometry(0.11, 1.15, 1, 6);
      ribbonGeo.translate(0, -0.575, 0);
      const ribbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
      ribbonMesh.position.set(tipPos.x * 0.94, tipPos.y - 0.08, tipPos.z + 0.48);
      wingGroup.add(ribbonMesh);
      dynamicRibbons.push({
        mesh: ribbonMesh,
        basePos: new Float32Array(ribbonGeo.attributes.position.array),
        phase: side * 1.4
      });

      // Miniature Glowing Cyan Spirit Charm dangling from outer wingtip
      const charmGroup = new THREE.Group();
      charmGroup.position.copy(tipPos);
      wingGroup.add(charmGroup);

      const charmCord = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.28, 6), goldMat);
      charmCord.position.y = -0.14;
      charmGroup.add(charmCord);

      const charmGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.048, 0), crystalMat);
      charmGem.position.y = -0.30;
      charmGroup.add(charmGem);

      // Anchor point for tension cable (local to wingGroup)
      const cableAnchorLocal = sparCurve.getPoint(0.68);
      const cableGeo = new THREE.CylinderGeometry(0.008, 0.008, 1, 6);
      const cableMesh = new THREE.Mesh(cableGeo, cableMat);
      gliderRoot.add(cableMesh);
      dynamicCables.push({
        mesh: cableMesh,
        wingGroup,
        anchorLocal: cableAnchorLocal,
        gripLocal: new THREE.Vector3(side * 0.52, -0.82, -0.05)
      });

      return wingGroup;
    }

    const leftWingGroup = buildWing(-1);
    const rightWingGroup = buildWing(1);

    // Two additional flowing silk ribbons hanging from the handgrip bar
    [-0.58, 0.58].forEach((xPos, idx) => {
      const rGeo = new THREE.PlaneGeometry(0.08, 0.78, 1, 5);
      rGeo.translate(0, -0.39, 0);
      const rMesh = new THREE.Mesh(rGeo, ribbonMat);
      rMesh.position.set(xPos, -0.84, -0.05);
      centralGroup.add(rMesh);
      dynamicRibbons.push({
        mesh: rMesh,
        basePos: new Float32Array(rGeo.attributes.position.array),
        phase: idx * 2.3 + 0.7
      });
    });

    // The source faces -Z and its crossbar is (0,-.82,-.05). The game faces +Z
    // and positions the prop origin between the hands. Offset after rotation/scale.
    const root = new THREE.Group();
    root.name = 'AetherWingVisual';
    const scale = 0.75;
    gliderRoot.scale.setScalar(scale);
    gliderRoot.rotation.y = Math.PI;
    gliderRoot.position.set(0, 0.82 * scale, -0.05 * scale);
    root.add(gliderRoot);
    const tempVecA = new THREE.Vector3(), tempVecB = new THREE.Vector3(), tempDir = new THREE.Vector3();
    const upVec = new THREE.Vector3(0,1,0);
    let t = 0;
    root.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false; } });
    const update = (dt = 0, unfold = 1) => {
      t += Math.max(0, Math.min(0.1, Number(dt) || 0));
      const f = 1 - THREE.MathUtils.clamp(unfold, 0, 1);
      leftWingGroup.rotation.y = f * 1.18;
      leftWingGroup.rotation.z = f * 0.72;
      rightWingGroup.rotation.y = -f * 1.18;
      rightWingGroup.rotation.z = -f * 0.72;
      for (const { mesh, wingGroup, anchorLocal, gripLocal } of dynamicCables) {
        wingGroup.updateMatrix();
        tempVecA.copy(anchorLocal).applyMatrix4(wingGroup.matrix);
        tempVecB.copy(gripLocal);
        const dist = tempVecA.distanceTo(tempVecB);
        mesh.position.copy(tempVecA).add(tempVecB).multiplyScalar(0.5);
        mesh.scale.set(1, dist, 1);
        tempDir.subVectors(tempVecB, tempVecA).normalize();
        mesh.quaternion.setFromUnitVectors(upVec, tempDir);
      }
      crystalMesh.rotation.y = t * 1.1;
      crystalMesh.position.y = Math.sin(t * 2.6) * 0.035;
      gimbalOuter.rotation.y = -t * 0.6;
      gimbalInner.rotation.z = t * 0.88;
      canopyMat.emissiveIntensity = 0.55 + Math.sin(t * 2) * 0.12;
      for (const { geometry, restPos, segU, segV } of clothMeshes) {
        const attr = geometry.attributes.position;
        for (let iu = 0; iu <= segU; iu++) for (let iv = 0; iv <= segV; iv++) {
          const u = iu / segU, v = iv / segV, i = (iu * (segV + 1) + iv) * 3;
          attr.array[i + 1] = restPos[i + 1] + (Math.sin(u * Math.PI) * .09 + Math.sin(t * 6.5 - v * 6.5 + u * 3) * .042) * Math.pow(v, 1.35) * (1 - f * .85);
        }
        attr.needsUpdate = true;
        geometry.computeVertexNormals();
      }
      for (const { mesh, basePos, phase } of dynamicRibbons) {
        const attr = mesh.geometry.attributes.position;
        for (let i = 0; i < attr.count; i++) {
          const ix = i * 3, d = -basePos[ix + 1];
          attr.array[ix] = basePos[ix] + Math.sin(t * 5.5 - d * 4.2 + phase) * .14 * d;
          attr.array[ix + 2] = basePos[ix + 2] + d * .78;
        }
        attr.needsUpdate = true;
      }
    };
    update(0, 0);
    return { root, update, dispose() {
      const geometries = new Set(), materials = new Set(), textures = new Set();
      root.traverse(o => { if (o.isMesh) { geometries.add(o.geometry); materials.add(o.material); } });
      for (const mat of materials) { if (mat.map) textures.add(mat.map); if (mat.emissiveMap) textures.add(mat.emissiveMap); mat.dispose(); }
      for (const geo of geometries) geo.dispose();
      for (const tex of textures) tex.dispose();
      root.removeFromParent();
    } };
}
