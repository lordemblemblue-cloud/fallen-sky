// Owner-supplied Phantom Legion viewer, 2026-12-03. Native visual only.
// No enemy registration, collision, damage, rewards, renderer, or DOM.
import * as THREE from 'three';
    const THEMES = {
      cyan: {
        armor: 0x263040,
        trim: 0x5c6e85,
        cloth: 0x161f2e,
        energy: 0x22d3ee,
        bgTop: 0x0b1220,
        bgBot: 0x05070c,
        rim: 0x38bdf8,
        dot: '#22d3ee'
      },
      violet: {
        armor: 0x252036,
        trim: 0x6b5b8c,
        cloth: 0x171226,
        energy: 0xa855f7,
        bgTop: 0x130b24,
        bgBot: 0x07040d,
        rim: 0xc084fc,
        dot: '#a855f7'
      },
      crimson: {
        armor: 0x2b1e22,
        trim: 0x7a4c53,
        cloth: 0x1c1013,
        energy: 0xf43f5e,
        bgTop: 0x210a10,
        bgBot: 0x0a0406,
        rim: 0xfb7185,
        dot: '#f43f5e'
      },
      sumie: {
        armor: 0xdbe2ea,
        trim: 0x1e293b,
        cloth: 0x0f172a,
        energy: 0x0f172a,
        bgTop: 0x1e242d,
        bgBot: 0x0d1117,
        rim: 0xe2e8f0,
        dot: '#f8fafc',
        isSumie: true
      }
    };
export const PHANTOM_LEGION_ROLES = Object.freeze(['captain','vanguard','halberdier','marksman']);
export const PHANTOM_LEGION_MODES = Object.freeze(['idle','march','attack','guard','phase']);
export function createPhantomLegionVisual({theme='cyan'}={}) {
    const palette = THEMES[theme] || THEMES.cyan;
    const state = {animMode:'idle',animTime:0,floatSep:1,glowIntensity:1.2};
    const group = new THREE.Group();
    group.name='ScriptedPhantomLegion';
    group.userData={scripted:true,invulnerable:true,nonCollider:true,decorativeOnly:true,targetable:false};
    const armorMat = new THREE.MeshStandardMaterial({
      color: palette.armor,
      roughness: 0.42,
      metalness: 0.72,
      flatShading: true,
      transparent: true,
      opacity: 1.0
    });

    const trimMat = new THREE.MeshStandardMaterial({
      color: palette.trim,
      roughness: 0.32,
      metalness: 0.85,
      flatShading: true,
      transparent: true,
      opacity: 1.0
    });

    const clothMat = new THREE.MeshStandardMaterial({
      color: palette.cloth,
      roughness: 0.85,
      metalness: 0.1,
      flatShading: true,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.94
    });

    const visorVoidMat = new THREE.MeshBasicMaterial({
      color: 0x030508
    });

    const coreMat = new THREE.MeshStandardMaterial({
      color: palette.energy,
      emissive: new THREE.Color(palette.energy),
      emissiveIntensity: 1.5,
      roughness: 0.2,
      metalness: 0.1,
      flatShading: true,
      transparent: true,
      opacity: 0.72
    });

    const glowMat = new THREE.MeshBasicMaterial({
      color: palette.energy,
      transparent: true,
      opacity: 0.95
    });
    function makePolyMesh(geometry,material) {
      const mesh = new THREE.Mesh(geometry,material);
      mesh.castShadow=false;mesh.receiveShadow=false;
      return mesh;
    }
    function createBaseRig(config) {
      const root = new THREE.Group();
      const body = new THREE.Group(); // Hovering torso + limbs container
      body.position.y = 0.22;
      root.add(body);

      const floatParts = []; // { obj, basePos, floatVec }
      const registerFloat = (obj, fx, fy, fz) => {
        floatParts.push({
          obj,
          basePos: obj.position.clone(),
          floatVec: new THREE.Vector3(fx, fy, fz)
        });
      };

      // --- Spectral Inner Core (Pulsing Soul Torso) ---
      const torsoGroup = new THREE.Group();
      torsoGroup.position.set(0, 1.32, 0);
      body.add(torsoGroup);

      const soulCore = makePolyMesh(new THREE.OctahedronGeometry(0.28, 0), coreMat, { castShadow: false, outline: false });
      soulCore.scale.set(0.95, 1.45, 0.75);
      torsoGroup.add(soulCore);

      // Chest Cuirass (Faceted Low-Poly Armor)
      const chest = makePolyMesh(new THREE.CylinderGeometry(0.32, 0.22, 0.56, 6), armorMat);
      chest.position.set(0, 0.06, 0);
      torsoGroup.add(chest);
      registerFloat(chest, 0, 0.04, 0.04);

      // Chest Rune Emblem
      const runeEmblem = makePolyMesh(new THREE.OctahedronGeometry(0.09, 0), glowMat, { castShadow: false, outline: false });
      runeEmblem.scale.set(0.7, 1.3, 0.3);
      runeEmblem.position.set(0, 0.1, 0.27);
      torsoGroup.add(runeEmblem);

      // Waist / Faulds
      const waist = makePolyMesh(new THREE.CylinderGeometry(0.22, 0.26, 0.22, 6), trimMat);
      waist.position.set(0, -0.32, 0);
      torsoGroup.add(waist);
      registerFloat(waist, 0, -0.05, 0);

      // --- Head / Helmet Group ---
      const headGroup = new THREE.Group();
      headGroup.position.set(0, 0.56, 0);
      torsoGroup.add(headGroup);
      registerFloat(headGroup, 0, 0.12, 0);

      // Dark Recessed Visor Void + Glowing Eye Slits
      const visorVoid = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.13, 0.2, 6), visorVoidMat);
      visorVoid.position.set(0, 0.02, 0.04);
      headGroup.add(visorVoid);

      const leftEye = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.025, 0.04), glowMat);
      leftEye.position.set(-0.065, 0.03, 0.16);
      leftEye.rotation.z = -0.18;
      headGroup.add(leftEye);

      const rightEye = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.025, 0.04), glowMat);
      rightEye.position.set(0.065, 0.03, 0.16);
      rightEye.rotation.z = 0.18;
      headGroup.add(rightEye);

      // --- Floating Shoulders & Arms ---
      const leftArm = new THREE.Group();
      leftArm.position.set(-0.46, 0.26, 0);
      torsoGroup.add(leftArm);
      registerFloat(leftArm, -0.1, 0.05, 0);

      const rightArm = new THREE.Group();
      rightArm.position.set(0.46, 0.26, 0);
      torsoGroup.add(rightArm);
      registerFloat(rightArm, 0.1, 0.05, 0);

      // Floating Forearms / Gauntlets
      const lGauntlet = makePolyMesh(new THREE.CylinderGeometry(0.09, 0.07, 0.34, 5), armorMat);
      lGauntlet.position.set(-0.04, -0.44, 0.08);
      leftArm.add(lGauntlet);

      const rGauntlet = makePolyMesh(new THREE.CylinderGeometry(0.09, 0.07, 0.34, 5), armorMat);
      rGauntlet.position.set(0.04, -0.44, 0.08);
      rightArm.add(rGauntlet);

      // --- Floating Armored Greaves (Legs) ---
      const leftLeg = new THREE.Group();
      leftLeg.position.set(-0.2, 0.72, 0);
      body.add(leftLeg);
      registerFloat(leftLeg, -0.05, -0.1, 0);

      const rightLeg = new THREE.Group();
      rightLeg.position.set(0.2, 0.72, 0);
      body.add(rightLeg);
      registerFloat(rightLeg, 0.05, -0.1, 0);

      [leftLeg, rightLeg].forEach((leg) => {
        const knee = makePolyMesh(new THREE.OctahedronGeometry(0.1, 0), trimMat);
        knee.position.set(0, -0.12, 0.04);
        leg.add(knee);

        const greave = makePolyMesh(new THREE.ConeGeometry(0.11, 0.54, 5), armorMat);
        greave.rotation.x = Math.PI;
        greave.position.set(0, -0.42, 0);
        leg.add(greave);
      });

      // --- Tattered Spectral Tabard / Cloak Strips ---
      const clothStrips = [];
      const addClothStrip = (parent, x, y, z, w, h, rotY = 0) => {
        const geo = new THREE.PlaneGeometry(w, h, 2, 6);
        geo.translate(0, -h / 2, 0);
        // Taper bottom vertices into a jagged point
        const pos = geo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const py = pos.getY(i);
          if (py < -h * 0.75) {
            pos.setX(i, pos.getX(i) * 0.35);
          }
        }
        geo.computeVertexNormals();
        const mesh = makePolyMesh(geo, clothMat, { outline: false });
        mesh.position.set(x, y, z);
        mesh.rotation.y = rotY;
        parent.add(mesh);
        clothStrips.push({
          mesh,
          basePos: new Float32Array(geo.attributes.position.array),
          phase: x * 2.5 + z
        });
      };

      return {
        root,
        body,
        torsoGroup,
        soulCore,
        headGroup,
        leftArm,
        rightArm,
        leftLeg,
        rightLeg,
        floatParts,
        registerFloat,
        clothStrips,
        addClothStrip,
        name: config.name,
        role: config.role,
        id: config.id
      };
    }

    // -------------------------------------------------------------------------
    // 1. PHANTOM VANGUARD (Mini-Mob)
    // -------------------------------------------------------------------------
    function buildVanguard() {
      const rig = createBaseRig({ id: 'vanguard', name: 'Phantom Vanguard', role: 'Mini-Mob' });

      // Horned Sallet Helm
      const dome = makePolyMesh(new THREE.ConeGeometry(0.24, 0.38, 6), armorMat);
      dome.position.set(0, 0.14, 0);
      rig.headGroup.add(dome);

      [-1, 1].forEach((side) => {
        const horn = makePolyMesh(new THREE.ConeGeometry(0.055, 0.34, 4), trimMat);
        horn.position.set(side * 0.2, 0.22, 0.02);
        horn.rotation.z = -side * 0.65;
        horn.rotation.x = 0.2;
        rig.headGroup.add(horn);
      });

      // Layered Faceted Pauldrons
      [-1, 1].forEach((side) => {
        const arm = side === -1 ? rig.leftArm : rig.rightArm;
        const pTop = makePolyMesh(new THREE.ConeGeometry(0.22, 0.26, 5), armorMat);
        pTop.position.set(side * 0.04, 0.06, 0);
        pTop.rotation.z = -side * 0.45;
        arm.add(pTop);

        const pRim = makePolyMesh(new THREE.BoxGeometry(0.26, 0.07, 0.24), trimMat);
        pRim.position.set(side * 0.06, -0.06, 0);
        pRim.rotation.z = -side * 0.25;
        arm.add(pRim);
      });

      // Tattered Front & Back Tabard
      rig.addClothStrip(rig.torsoGroup, 0, -0.36, 0.2, 0.28, 0.72);
      rig.addClothStrip(rig.torsoGroup, 0, -0.36, -0.2, 0.34, 0.82);

      // Jagged Low-Poly Broadsword (Right Hand)
      const sword = new THREE.Group();
      sword.position.set(0.04, -0.58, 0.24);
      sword.rotation.x = Math.PI * 0.45;
      rig.rightArm.add(sword);

      const hilt = makePolyMesh(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 5), trimMat);
      sword.add(hilt);
      const guard = makePolyMesh(new THREE.BoxGeometry(0.32, 0.06, 0.08), trimMat);
      guard.position.y = 0.16;
      sword.add(guard);
      const blade = makePolyMesh(new THREE.ConeGeometry(0.09, 1.15, 4), armorMat);
      blade.scale.set(1, 1, 0.35);
      blade.position.y = 0.75;
      sword.add(blade);
      const bladeCore = makePolyMesh(new THREE.BoxGeometry(0.03, 0.85, 0.04), glowMat, { castShadow: false, outline: false });
      bladeCore.position.y = 0.62;
      sword.add(bladeCore);

      // Angular Kite Shield with Glowing Energy Crest (Left Hand)
      const shield = new THREE.Group();
      shield.position.set(-0.16, -0.44, 0.22);
      shield.rotation.y = 0.35;
      rig.leftArm.add(shield);

      const shieldBody = makePolyMesh(new THREE.CylinderGeometry(0.42, 0.08, 0.92, 4), armorMat);
      shieldBody.scale.set(1.0, 1.0, 0.22);
      shield.add(shieldBody);

      const crest = makePolyMesh(new THREE.OctahedronGeometry(0.16, 0), glowMat, { castShadow: false, outline: false });
      crest.scale.set(0.8, 1.4, 0.25);
      crest.position.set(0, 0.08, 0.09);
      shield.add(crest);

      return rig;
    }

    // -------------------------------------------------------------------------
    // 2. SPECTRAL HALBERDIER (Mini-Mob)
    // -------------------------------------------------------------------------
    function buildHalberdier() {
      const rig = createBaseRig({ id: 'halberdier', name: 'Spectral Halberdier', role: 'Mini-Mob' });
      rig.body.scale.set(1.02, 1.08, 1.02); // Taller polearm warrior

      // Crested Barbute Helm
      const helm = makePolyMesh(new THREE.CylinderGeometry(0.18, 0.21, 0.36, 6), armorMat);
      helm.position.set(0, 0.08, 0);
      rig.headGroup.add(helm);

      const crestFin = makePolyMesh(new THREE.BoxGeometry(0.05, 0.32, 0.36), trimMat);
      crestFin.position.set(0, 0.28, -0.02);
      rig.headGroup.add(crestFin);

      // Heavy Asymmetrical Shoulder Armor
      const lPauldron = makePolyMesh(new THREE.DodecahedronGeometry(0.24, 0), armorMat);
      lPauldron.scale.set(1.2, 0.9, 1.0);
      lPauldron.position.set(-0.08, 0.06, 0);
      rig.leftArm.add(lPauldron);

      const rPauldron = makePolyMesh(new THREE.ConeGeometry(0.2, 0.28, 5), trimMat);
      rPauldron.position.set(0.04, 0.08, 0);
      rPauldron.rotation.z = -0.35;
      rig.rightArm.add(rPauldron);

      // Segmented Waist Faulds
      [-0.24, 0.24].forEach((xOff) => {
        const fauld = makePolyMesh(new THREE.BoxGeometry(0.18, 0.36, 0.26), armorMat);
        fauld.position.set(xOff, -0.45, 0);
        fauld.rotation.z = -Math.sign(xOff) * 0.22;
        rig.torsoGroup.add(fauld);
      });
      rig.addClothStrip(rig.torsoGroup, 0, -0.38, -0.22, 0.36, 0.95);

      // Long Ornate Low-Poly Halberd with Glowing Crescent Energy Blade
      const halberd = new THREE.Group();
      halberd.position.set(0.06, -0.46, 0.26);
      halberd.rotation.x = 0.22;
      rig.rightArm.add(halberd);

      const shaft = makePolyMesh(new THREE.CylinderGeometry(0.028, 0.032, 2.55, 6), trimMat);
      shaft.position.y = 0.45;
      halberd.add(shaft);

      const spearTip = makePolyMesh(new THREE.ConeGeometry(0.075, 0.48, 4), armorMat);
      spearTip.position.y = 1.92;
      halberd.add(spearTip);

      // Crescent Energy Axe Blade
      const axeBlade = makePolyMesh(new THREE.ConeGeometry(0.32, 0.56, 4), glowMat, { castShadow: false, outline: false });
      axeBlade.scale.set(0.18, 1.0, 1.2);
      axeBlade.rotation.x = Math.PI / 2;
      axeBlade.position.set(0, 1.48, 0.22);
      halberd.add(axeBlade);

      const backSpike = makePolyMesh(new THREE.ConeGeometry(0.055, 0.28, 4), trimMat);
      backSpike.rotation.x = -Math.PI / 2;
      backSpike.position.set(0, 1.5, -0.16);
      halberd.add(backSpike);

      return rig;
    }

    // -------------------------------------------------------------------------
    // 3. WRAITH MARKSMAN (Mini-Mob)
    // -------------------------------------------------------------------------
    function buildMarksman() {
      const rig = createBaseRig({ id: 'marksman', name: 'Wraith Marksman', role: 'Mini-Mob' });
      rig.body.scale.set(0.92, 0.96, 0.92); // Agile leaner silhouette

      // Low-Poly Hooded Cowl & Angular Skull-Visor Mask
      const cowl = makePolyMesh(new THREE.ConeGeometry(0.27, 0.46, 6), clothMat);
      cowl.position.set(0, 0.12, -0.04);
      cowl.rotation.x = -0.25;
      rig.headGroup.add(cowl);

      const skullMask = makePolyMesh(new THREE.ConeGeometry(0.14, 0.22, 4), trimMat);
      skullMask.rotation.x = Math.PI;
      skullMask.position.set(0, -0.02, 0.14);
      rig.headGroup.add(skullMask);

      // Asymmetrical Archer Shoulder Guard (Left)
      const archerGuard = makePolyMesh(new THREE.ConeGeometry(0.22, 0.34, 4), armorMat);
      archerGuard.position.set(-0.06, 0.08, 0);
      archerGuard.rotation.z = 0.55;
      rig.leftArm.add(archerGuard);

      // Quiver of Glowing Arrows on Back
      const quiver = new THREE.Group();
      quiver.position.set(0.18, 0.1, -0.28);
      quiver.rotation.z = -0.32;
      rig.torsoGroup.add(quiver);

      const qTube = makePolyMesh(new THREE.CylinderGeometry(0.08, 0.055, 0.52, 5), armorMat);
      quiver.add(qTube);
      [-0.03, 0, 0.03].forEach((ox) => {
        const fletch = makePolyMesh(new THREE.ConeGeometry(0.03, 0.14, 4), glowMat, { castShadow: false, outline: false });
        fletch.position.set(ox, 0.3, ox * 0.6);
        quiver.add(fletch);
      });

      // Flowing Scout Scarf Strips
      rig.addClothStrip(rig.torsoGroup, -0.14, 0.26, -0.24, 0.18, 1.05, 0.2);
      rig.addClothStrip(rig.torsoGroup, 0.12, 0.26, -0.24, 0.16, 0.92, -0.2);

      // Recurve Phantom Bow (Left Hand)
      const bow = new THREE.Group();
      bow.position.set(-0.08, -0.44, 0.3);
      rig.leftArm.add(bow);

      const upperLimb = makePolyMesh(new THREE.BoxGeometry(0.045, 0.62, 0.08), armorMat);
      upperLimb.position.set(0, 0.28, 0.06);
      upperLimb.rotation.x = -0.28;
      bow.add(upperLimb);

      const lowerLimb = makePolyMesh(new THREE.BoxGeometry(0.045, 0.62, 0.08), armorMat);
      lowerLimb.position.set(0, -0.28, 0.06);
      lowerLimb.rotation.x = 0.28;
      bow.add(lowerLimb);

      const bowString = makePolyMesh(new THREE.CylinderGeometry(0.006, 0.006, 1.12, 4), glowMat, { castShadow: false, outline: false });
      bowString.position.set(0, 0, -0.06);
      bow.add(bowString);

      // Nocked Glowing Energy Arrow
      const nockedArrow = makePolyMesh(new THREE.CylinderGeometry(0.014, 0.014, 0.95, 4), glowMat, { castShadow: false, outline: false });
      nockedArrow.rotation.x = Math.PI / 2;
      nockedArrow.position.set(0, 0, 0.22);
      bow.add(nockedArrow);
      rig.nockedArrow = nockedArrow;

      return rig;
    }

    // -------------------------------------------------------------------------
    // 4. DREAD CAPTAIN (Mini-Boss — 1.35x Scale)
    // -------------------------------------------------------------------------
    function buildDreadCaptain() {
      const rig = createBaseRig({ id: 'captain', name: 'Dread Captain', role: 'Mini-Boss' });
      rig.root.scale.setScalar(1.35);

      // Crowned Horned Greathelm
      const greathelm = makePolyMesh(new THREE.CylinderGeometry(0.22, 0.24, 0.42, 6), armorMat);
      greathelm.position.set(0, 0.1, 0);
      rig.headGroup.add(greathelm);

      // Crown Spikes
      for (let i = 0; i < 5; i++) {
        const ang = (i / 5) * Math.PI * 2;
        const spike = makePolyMesh(new THREE.ConeGeometry(0.045, 0.2, 4), trimMat);
        spike.position.set(Math.cos(ang) * 0.18, 0.35, Math.sin(ang) * 0.18);
        rig.headGroup.add(spike);
      }

      // Massive Sweeping Boss Horns
      [-1, 1].forEach((side) => {
        const horn = makePolyMesh(new THREE.ConeGeometry(0.07, 0.52, 5), trimMat);
        horn.position.set(side * 0.28, 0.28, 0.04);
        horn.rotation.z = -side * 0.85;
        horn.rotation.x = 0.25;
        rig.headGroup.add(horn);
      });

      // Rib-Plated Armor Bars over Bright Pulsing Soul Core
      [-0.08, 0.06, 0.2].forEach((yPos) => {
        const rib = makePolyMesh(new THREE.BoxGeometry(0.54, 0.055, 0.12), trimMat);
        rib.position.set(0, yPos, 0.24);
        rig.torsoGroup.add(rib);
      });

      // Spiked Double-Layered Pauldrons
      [-1, 1].forEach((side) => {
        const arm = side === -1 ? rig.leftArm : rig.rightArm;
        const p1 = makePolyMesh(new THREE.DodecahedronGeometry(0.25, 0), armorMat);
        p1.position.set(side * 0.08, 0.08, 0);
        arm.add(p1);

        const pSpike = makePolyMesh(new THREE.ConeGeometry(0.065, 0.34, 4), trimMat);
        pSpike.position.set(side * 0.18, 0.28, 0);
        pSpike.rotation.z = -side * 0.45;
        arm.add(pSpike);
      });

      // Multi-Strip Flowing Tattered Boss Cape
      [-0.26, 0, 0.26].forEach((xOff) => {
        rig.addClothStrip(rig.torsoGroup, xOff, 0.34, -0.26, 0.28, 1.38);
      });

      // Massive Rune-Etched Greatsword (Right Hand)
      const gs = new THREE.Group();
      gs.position.set(0.06, -0.56, 0.28);
      gs.rotation.x = Math.PI * 0.42;
      rig.rightArm.add(gs);

      const gsHilt = makePolyMesh(new THREE.CylinderGeometry(0.036, 0.036, 0.42, 6), trimMat);
      gs.add(gsHilt);
      const gsGuard = makePolyMesh(new THREE.BoxGeometry(0.52, 0.09, 0.12), trimMat);
      gsGuard.position.y = 0.22;
      gs.add(gsGuard);

      const gsBlade = makePolyMesh(new THREE.ConeGeometry(0.15, 1.68, 4), armorMat);
      gsBlade.scale.set(1, 1, 0.3);
      gsBlade.position.y = 1.05;
      gs.add(gsBlade);

      const gsRuneStrip = makePolyMesh(new THREE.BoxGeometry(0.05, 1.25, 0.06), glowMat, { castShadow: false, outline: false });
      gsRuneStrip.position.y = 0.88;
      gs.add(gsRuneStrip);

      // Slow-Rotating Halo of Floating Spectral Shards Behind Shoulders
      const haloGroup = new THREE.Group();
      haloGroup.position.set(0, 0.35, -0.34);
      rig.torsoGroup.add(haloGroup);
      for (let i = 0; i < 7; i++) {
        const ang = (i / 7) * Math.PI * 2;
        const shard = makePolyMesh(new THREE.OctahedronGeometry(0.085, 0), glowMat, { castShadow: false, outline: false });
        shard.scale.set(0.6, 1.5, 0.6);
        shard.position.set(Math.cos(ang) * 0.68, Math.sin(ang) * 0.68, 0);
        shard.rotation.z = ang - Math.PI / 2;
        haloGroup.add(shard);
      }
      rig.haloGroup = haloGroup;

      return rig;
    }
    const units = { captain:buildDreadCaptain(),vanguard:buildVanguard(),halberdier:buildHalberdier(),marksman:buildMarksman() };
    const squadPositions = {
      captain: new THREE.Vector3(0, 0, 1.35),
      vanguard: new THREE.Vector3(-2.15, 0, -0.35),
      halberdier: new THREE.Vector3(2.15, 0, -0.35),
      marksman: new THREE.Vector3(0, 0, -2.15)
    };

    for(const key of PHANTOM_LEGION_ROLES){
      const u=units[key];
      u.root.position.copy(squadPositions[key]);
      group.add(u.root);
    }
    const shockwaveMat = new THREE.MeshBasicMaterial({color:palette.energy,transparent:true,opacity:0,side:THREE.DoubleSide,depthWrite:false});
    const shockwaveRing = new THREE.Mesh(new THREE.RingGeometry(.6,1.1,24),shockwaveMat);
    shockwaveRing.rotation.x=-Math.PI/2;
    group.add(shockwaveRing);
    const arrowStreakGroup=new THREE.Group();
    const arrow=new THREE.Mesh(new THREE.CylinderGeometry(.018,.045,1.6,6),glowMat);
    arrow.rotation.x=Math.PI/2;
    arrowStreakGroup.add(arrow);
    group.add(arrowStreakGroup);
    let t=0,disposed=false;
    function update(dt,requestedMode='idle'){
      if(disposed)return;
      const step=Number.isFinite(dt)?Math.max(0,Math.min(.1,dt)):0;
      t+=step;
      const next=PHANTOM_LEGION_MODES.includes(requestedMode)?requestedMode:'idle';
      if(next!==state.animMode){state.animMode=next;state.animTime=0;}
      state.animTime+=step;
      // The source uses role-specific attack choreography; effects are visual only.
      const mode = state.animMode;
      const isPhase = mode === 'phase';
      const isGuard = mode === 'guard';
      const isAttack = mode === 'attack';
      const isMarch = mode === 'march';

      // Phase Shift destabilization wave (0 -> 1 -> 0)
      const phaseWave = isPhase ? Math.sin(state.animTime * 3.5) * 0.5 + 0.5 : 0;
      const armorAlpha = isPhase ? 1.0 - phaseWave * 0.68 : 1.0;
      armorMat.opacity = armorAlpha;
      trimMat.opacity = armorAlpha;

      // Spectral Core Glow Pulse
      const glowMult = state.glowIntensity * (isGuard ? 1.55 : isPhase ? 1.85 : 1.0);
      coreMat.emissiveIntensity = (1.15 + Math.sin(t * 3.2) * 0.35) * glowMult;

      let showArrowStreak=false,shockwaveActive=false;
      // Animate Each Visible Phantom Unit
      Object.entries(units).forEach(([key, u], idx) => {
        if (!u.root.visible) return;
        const phaseOff = idx * 1.1;

        // 1. Haunted Hover & Breathing
        const hoverY = 0.22 + Math.sin(t * 2.2 + phaseOff) * 0.075;
        u.body.position.y = hoverY;
        const breathe = 1.0 + Math.sin(t * 2.6 + phaseOff) * 0.035;
        u.soulCore.scale.set(0.95 * breathe, 1.45 * breathe, 0.75 * breathe);

        // 2. Armor Float Separation + Phase Shift Drift
        const sep = state.floatSep + phaseWave * 3.2;
        u.floatParts.forEach(({ obj, basePos, floatVec }) => {
          obj.position.copy(basePos).addScaledVector(floatVec, sep);
        });

        if (u.nockedArrow) u.nockedArrow.visible = true;
        // 3. Base Pose Reset
        u.torsoGroup.rotation.set(0, 0, 0);
        u.leftArm.rotation.set(0, 0, 0);
        u.rightArm.rotation.set(0, 0, 0);
        u.leftLeg.rotation.set(0, 0, 0);
        u.rightLeg.rotation.set(0, 0, 0);

        // 4. Mode-Specific Combat & Locomotion Animations
        if (mode === 'idle') {
          u.leftArm.rotation.x = Math.sin(t * 1.8 + phaseOff) * 0.08;
          u.rightArm.rotation.x = -Math.sin(t * 1.8 + phaseOff) * 0.08;
          u.torsoGroup.rotation.y = Math.sin(t * 0.9 + phaseOff) * 0.06;
        } else if (isMarch) {
          const stride = Math.sin(t * 5.2 + phaseOff);
          u.torsoGroup.rotation.x = 0.16;
          u.body.position.y = hoverY + Math.abs(stride) * 0.06;
          u.leftLeg.rotation.x = stride * 0.42;
          u.rightLeg.rotation.x = -stride * 0.42;
          u.leftArm.rotation.x = -stride * 0.35;
          u.rightArm.rotation.x = stride * 0.35;
        } else if (isGuard) {
          u.torsoGroup.rotation.x = 0.12;
          u.torsoGroup.rotation.y = 0.25;
          u.leftArm.rotation.set(-0.75, 0.55, 0.2);
          u.rightArm.rotation.set(-0.55, -0.35, -0.2);
        } else if (isAttack) {
          const atkCycle = (state.animTime * 1.35 + idx * 0.2) % 1.0;

          if (key === 'vanguard') {
            // Heavy broadsword slash + shield bash
            const swing = Math.sin(atkCycle * Math.PI * 2);
            u.torsoGroup.rotation.y = swing * 0.45;
            u.rightArm.rotation.set(-1.1 + swing * 1.2, 0, -0.25);
            u.leftArm.rotation.set(-0.6 - swing * 0.4, 0.4, 0);
          } else if (key === 'halberdier') {
            // Sweeping horizontal cleave
            const cleave = Math.sin(atkCycle * Math.PI * 2);
            u.torsoGroup.rotation.y = cleave * 0.65;
            u.rightArm.rotation.set(-0.9, cleave * 0.7, -0.4);
            u.leftArm.rotation.set(-0.7, 0.3, 0);
          } else if (key === 'marksman') {
            // Draw bow & fire luminous energy arrow streak
            u.torsoGroup.rotation.y = 0.55;
            u.leftArm.rotation.set(-1.35, -0.45, 0);
            
            u.rightArm.rotation.set(-1.35, 0.3, 0);
            if (u.nockedArrow) u.nockedArrow.visible = atkCycle < 0.62;

            if (atkCycle >= 0.62 && atkCycle < 0.96) {
              showArrowStreak = true;
              const flight = (atkCycle - 0.62) / 0.34;
              arrowStreakGroup.position.set(
                u.root.position.x,
                u.root.position.y + 1.55,
                u.root.position.z + 0.8 + flight * 7.5
              );
            }
          } else if (key === 'captain') {
            // Overhead Greatsword Slam + Expanding Ground Shockwave
            if (atkCycle < 0.45) {
              const windup = atkCycle / 0.45;
              u.torsoGroup.rotation.x = -0.25 * windup;
              u.rightArm.rotation.x = -2.4 * windup;
            } else if (atkCycle < 0.62) {
              const slam = (atkCycle - 0.45) / 0.17;
              u.torsoGroup.rotation.x = -0.25 + slam * 0.65;
              u.rightArm.rotation.x = -2.4 + slam * 2.75;
            } else {
              u.torsoGroup.rotation.x = 0.4 * (1 - (atkCycle - 0.62) / 0.38);
              u.rightArm.rotation.x = 0.35 * (1 - (atkCycle - 0.62) / 0.38);
              shockwaveActive = true;
              const sw = (atkCycle - 0.62) / 0.38;
              shockwaveRing.position.set(u.root.position.x, 0.16, u.root.position.z + 1.1);
              shockwaveRing.scale.setScalar(0.5 + sw * 4.5);
              shockwaveMat.opacity = (1 - sw) * 0.85;
            }
          }
        }

        // 5. Dread Captain Rotating Spectral Shard Halo
        if (u.haloGroup) {
          u.haloGroup.rotation.z = t * (isAttack ? 1.8 : 0.55);
        }

        // 6. Animated Tattered Cloth / Cape Strips
        u.clothStrips.forEach(({ mesh, basePos, phase }) => {
          const pos = mesh.geometry.attributes.position;
          const arr = pos.array;
          for (let i = 0; i < pos.count; i++) {
            const ix = i * 3;
            const drop = -basePos[ix + 1];
            const wave = Math.sin(t * 4.2 - drop * 3.5 + phase) * 0.14 * drop;
            arr[ix + 2] = basePos[ix + 2] + wave - (isMarch ? drop * 0.25 : 0);
          }
          pos.needsUpdate = true;
          mesh.geometry.computeVertexNormals();
        });
      });

      arrowStreakGroup.visible = showArrowStreak;
      if(!shockwaveActive)shockwaveMat.opacity=0;
    }
    update(0);
    return {group,update,dispose(){
      if(disposed)return;disposed=true;
      const geometries=new Set(),materials=new Set();
      group.traverse(o=>{if(o.isMesh){geometries.add(o.geometry);materials.add(o.material);}});
      for(const g of geometries)g.dispose();
      for(const m of materials)m.dispose();
      group.removeFromParent();
    }};
}