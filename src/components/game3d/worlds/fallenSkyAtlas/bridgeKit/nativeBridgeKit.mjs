// Native geometry extracted from the owner-supplied modular_bridge_kit_translucent_3d_webgpu_viewer.html.
// No viewer renderer, water, UI, camera, editor ports or external CDN dependency.
export function createNativeBridgeKit(THREE, theme="sapphire", {standardModules=true}={}) {
const DECK_W     = 5.20;           // Standardized total deck width
    const HALF_W     = DECK_W * 0.5;   // 2.60m
    const DECK_TOP_Y = 0.00;           // Standardized port deck-top elevation
    const SLAB_H     = 0.42;           // Deck slab thickness (-0.42m to 0.00m)
    const CURB_W     = 0.44;           // Curb width centered at X = ±2.38m (±2.16m to ±2.60m)
    const CURB_IN    = HALF_W - CURB_W;// 2.16m
    const CURB_H     = 0.28;           // Curb top at Y = +0.28m
    const RAIL_H     = 1.12;           // Handrail top at Y = +1.12m
    const INLAY_W    = 0.68;           // Center glowing inlay strip (±0.34m)
    const PIER_BOT_Y = -5.50;          // Standardized support pier base elevation

    // Material Themes (Role 0 = Stone/Arch/Pier, Role 1 = Deck Slab, Role 2 = Curb/Rail/Collar Trim, Role 3 = Deep Base)
    const THEMES = {
      sapphire: {
        stone: new THREE.Color(0x64748b),
        deck:  new THREE.Color(0x334155),
        trim:  new THREE.Color(0x94a3b8),
        base:  new THREE.Color(0x1e293b),
        inlay: 0x0ea5e9,
        glow:  0x38bdf8,
        dot:   '#38bdf8'
      },
      crimson: {
        stone: new THREE.Color(0x52525b),
        deck:  new THREE.Color(0x291d1a),
        trim:  new THREE.Color(0xe11d48),
        base:  new THREE.Color(0x18181b),
        inlay: 0xf43f5e,
        glow:  0xfb7185,
        dot:   '#f43f5e'
      },
      jade: {
        stone: new THREE.Color(0xe7e5e4),
        deck:  new THREE.Color(0xa8a29e),
        trim:  new THREE.Color(0x059669),
        base:  new THREE.Color(0x44403c),
        inlay: 0x10b981,
        glow:  0x34d399,
        dot:   '#10b981'
      }
    };
    let activeThemeKey = THEMES[theme] ? theme : 'sapphire';
    const registeredRoleGeos = [];

    // =========================================================================
    // 3. LOW-POLY PROCEDURAL MESH BUILDER (Flat-Shaded, Crisp Chamfers)
    // =========================================================================
    class BridgeGeoBuilder {
      constructor() {
        this.pos = [];
        this.roles = [];
        this.shades = [];
      }

      pushTri(ax, ay, az, bx, by, bz, cx, cy, cz, role = 0, shade = 1.0) {
        this.pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
        this.roles.push(role, role, role);
        this.shades.push(shade, shade, shade);
      }

      pushQuad(a, b, c, d, role = 0, shade = 1.0) {
        this.pushTri(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], role, shade);
        this.pushTri(a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2], role, shade);
      }

      // Loft a closed 2D cross-section [(rightOffset, yOffset), ...] between frame0 & frame1
      addLoft(f0, f1, prof0, prof1, role = 0, shade = 1.0, capStart = false, capEnd = false) {
        const n = prof0.length;
        const r0 = prof0.map(([rx, ry]) => [f0.p.x + f0.R.x * rx, f0.p.y + ry, f0.p.z + f0.R.z * rx]);
        const r1 = prof1.map(([rx, ry]) => [f1.p.x + f1.R.x * rx, f1.p.y + ry, f1.p.z + f1.R.z * rx]);

        for (let i = 0; i < n; i++) {
          const ni = (i + 1) % n;
          this.pushQuad(r0[i], r1[i], r1[ni], r0[ni], role, shade);
        }
        if (capStart && n >= 3) {
          for (let i = 1; i < n - 1; i++) this.pushTri(...r0[0], ...r0[i], ...r0[i + 1], role, shade * 0.92);
        }
        if (capEnd && n >= 3) {
          for (let i = 1; i < n - 1; i++) this.pushTri(...r1[0], ...r1[i + 1], ...r1[i], role, shade * 0.92);
        }
      }

      // Oriented low-poly box/frustum aligned to horizontal right-vector R and forward-vector F
      addBoxBasis(cx, cy, cz, R, F, wRight, hUp, lFwd, role = 0, shade = 1.0, topScale = 1.0) {
        const hw = wRight * 0.5, hh = hUp * 0.5, hl = lFwd * 0.5;
        const tw = hw * topScale, tl = hl * topScale;
        const pt = (rx, uy, fz) => [
          cx + R.x * rx + F.x * fz,
          cy + uy,
          cz + R.z * rx + F.z * fz
        ];
        const b0 = pt(-hw, -hh, -hl), b1 = pt(hw, -hh, -hl), b2 = pt(hw, -hh, hl), b3 = pt(-hw, -hh, hl);
        const t0 = pt(-tw,  hh, -tl), t1 = pt(tw,  hh, -tl), t2 = pt(tw,  hh, tl), t3 = pt(-tw,  hh, tl);

        this.pushQuad(t0, t3, t2, t1, role, shade * 1.05); // Top
        this.pushQuad(b0, b1, b2, b3, role, shade * 0.78); // Bottom
        this.pushQuad(b0, t0, t1, b1, role, shade * 0.92); // Back
        this.pushQuad(b2, t2, t3, b3, role, shade * 0.96); // Front
        this.pushQuad(b1, t1, t2, b2, role, shade * 0.88); // Right
        this.pushQuad(b3, t3, t0, b0, role, shade * 0.88); // Left
      }

      // Flush Standardized Beveled Port Collar Frame at an Open Connection Socket
      // Sits strictly INSIDE the piece (`0.00m` to `0.26m` inward from port plane) so mated collars kiss flush at 0.000m!
      addPortCollar(portPos, outwardDir) {
        const inDir = outwardDir.clone().negate(); // Points into the module body
        // Right vector when looking along inDir: (-inDir.z, 0, inDir.x) -> ensures consistent right-handed winding
        const R = new THREE.Vector3(-inDir.z, 0, inDir.x).normalize();

        const fFace = { p: portPos.clone(), R };
        const fIn   = { p: portPos.clone().addScaledVector(inDir, 0.24), R };

        // Collar wraps snugly around the standardized deck slab + left/right end-posts
        const collarSlab = [
          [-HALF_W - 0.08, -SLAB_H - 0.06],
          [ HALF_W + 0.08, -SLAB_H - 0.06],
          [ HALF_W + 0.08,  0.015],
          [-HALF_W - 0.08,  0.015]
        ];
        this.addLoft(fFace, fIn, collarSlab, collarSlab, 2, 1.06, true, true);

        // Twin Flush End-Newel Half-Posts at X = ±2.38m (matching CURB_W = 0.44m & RAIL_H = 1.12m)
        const postCenter = portPos.clone().addScaledVector(inDir, 0.14);
        for (const side of [-1, 1]) {
          const px = postCenter.x + R.x * (side * 2.38);
          const pz = postCenter.z + R.z * (side * 2.38);
          this.addBoxBasis(px, portPos.y + RAIL_H * 0.52, pz, R, inDir, CURB_W + 0.04, RAIL_H + 0.08, 0.28, 2, 1.08, 0.94);
        }
      }

      // Hydrodynamic Cutwater Support Pier extending down to PIER_BOT_Y (-5.5m)
      addCutwaterPier(cx, cz, R, F, topY = -SLAB_H, halfW = 2.75, thick = 1.38) {
        const pt = (rx, y, fz) => [cx + R.x * rx + F.x * fz, y, cz + R.z * rx + F.z * fz];
        const ring = (y, ws, zs) => {
          const w = halfW * ws, nose = (halfW + 0.92) * ws, z = (thick * 0.5) * zs;
          return [
            pt(-nose, y, 0), pt(-w, y, z), pt(w, y, z),
            pt( nose, y, 0), pt( w, y, -z), pt(-w, y, -z)
          ];
        };

        const rPlinthBot = ring(PIER_BOT_Y, 1.26, 1.38);
        const rPlinthTop = ring(PIER_BOT_Y + 0.85, 1.18, 1.28);
        const rShaftMid  = ring(-2.2, 1.0, 1.0);
        const rCapBot    = ring(topY - 0.36, 0.94, 0.94);
        const rCapTop    = ring(topY, 1.06, 1.14);

        const bands = [
          [rPlinthBot, rPlinthTop, 3, 0.92],
          [rPlinthTop, rShaftMid,  0, 0.94],
          [rShaftMid,  rCapBot,    0, 1.00],
          [rCapBot,    rCapTop,    2, 1.06]
        ];
        for (const [ra, rb, role, sh] of bands) {
          for (let i = 0; i < 6; i++) {
            const ni = (i + 1) % 6;
            this.pushQuad(ra[i], ra[ni], rb[ni], rb[i], role, sh);
          }
        }
        // Seal bottom & top of pier cleanly
        for (let i = 1; i < 5; i++) {
          this.pushTri(...rPlinthBot[0], ...rPlinthBot[i], ...rPlinthBot[i + 1], 3, 0.8);
          this.pushTri(...rCapTop[0], ...rCapTop[i + 1], ...rCapTop[i], 2, 1.05);
        }
      }

      // Stylized Faceted Low-Poly Lantern Pillar
      addLantern(px, py, pz, R, F, glowOut, postH = 1.45) {
        this.addBoxBasis(px, py + 0.20, pz, R, F, 0.42, 0.40, 0.42, 2, 1.04, 0.88);
        this.addBoxBasis(px, py + 0.40 + postH * 0.4, pz, R, F, 0.22, postH * 0.8, 0.22, 0, 0.96, 0.82);
        const capY = py + 0.40 + postH * 0.8 + 0.44;
        this.addBoxBasis(px, capY, pz, R, F, 0.54, 0.16, 0.54, 2, 1.10, 0.42);
        glowOut.push(new THREE.Vector3(px, capY - 0.24, pz));
      }

      build() {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
        const colors = new Float32Array(this.roles.length * 3);
        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        geo.computeVertexNormals();

        const rec = { geo, roles: this.roles, shades: this.shades };
        registeredRoleGeos.push(rec);
        applyThemeToGeo(rec, THEMES[activeThemeKey]);
        return geo;
      }
    }

    function applyThemeToGeo(rec, theme) {
      const arr = rec.geo.attributes.color.array;
      const tmp = new THREE.Color();
      for (let i = 0; i < rec.roles.length; i++) {
        const r = rec.roles[i];
        const base = r === 1 ? theme.deck : (r === 2 ? theme.trim : (r === 3 ? theme.base : theme.stone));
        tmp.copy(base).multiplyScalar(rec.shades[i]);
        arr[i * 3]     = tmp.r;
        arr[i * 3 + 1] = tmp.g;
        arr[i * 3 + 2] = tmp.b;
      }
      rec.geo.attributes.color.needsUpdate = true;
    }

    // =========================================================================
    // 4. STANDARDIZED CROSS-SECTION SPINE LOFTING ENGINE
    // =========================================================================
    // Exact profiles matching DECK_W = 5.2, SLAB_H = 0.42, CURB_W = 0.44 at ±2.38, RAIL_H = 1.12, INLAY_W = 0.68
    const PROF_SLAB = [
      [-HALF_W, -SLAB_H + 0.08],
      [-HALF_W + 0.12, -SLAB_H],
      [ HALF_W - 0.12, -SLAB_H],
      [ HALF_W, -SLAB_H + 0.08],
      [ HALF_W,  DECK_TOP_Y],
      [-HALF_W,  DECK_TOP_Y]
    ];
    const makeCurbProfile = (side) => {
      const xIn = side * CURB_IN;   // ±2.16m
      const xOut = side * HALF_W;   // ±2.60m
      return side < 0
        ? [[xOut, 0], [xIn, 0], [xIn + 0.04, CURB_H], [xOut + 0.03, CURB_H]]
        : [[xIn, 0], [xOut, 0], [xOut - 0.03, CURB_H], [xIn - 0.04, CURB_H]];
    };
    const makeRailProfile = (side) => {
      const cx = side * 2.38;
      return [
        [cx - 0.13, RAIL_H - 0.13],
        [cx + 0.13, RAIL_H - 0.13],
        [cx + 0.10, RAIL_H],
        [cx - 0.10, RAIL_H]
      ];
    };
    const PROF_INLAY = [
      [-INLAY_W * 0.5, 0.0],
      [ INLAY_W * 0.5, 0.0],
      [ INLAY_W * 0.44, 0.032],
      [-INLAY_W * 0.44, 0.032]
    ];

    // Build exact horizontal frames along a spine curve, with optional exact start/end tangent overrides
    function sampleSpineFrames(curveFn, segs, exactStartFwd = null, exactEndFwd = null) {
      const frames = [];
      const eps = 0.0015;
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const p = curveFn(u);
        let F;
        if (i === 0 && exactStartFwd) {
          F = exactStartFwd.clone().normalize();
        } else if (i === segs && exactEndFwd) {
          F = exactEndFwd.clone().normalize();
        } else {
          const p0 = curveFn(Math.max(0, u - eps));
          const p1 = curveFn(Math.min(1, u + eps));
          F = new THREE.Vector3(p1.x - p0.x, 0, p1.z - p0.z).normalize();
        }
        // Right-hand horizontal perpendicular when facing along F: (-F.z, 0, F.x)
        const R = new THREE.Vector3(-F.z, 0, F.x).normalize();
        frames.push({ p, F, R, u });
      }
      return frames;
    }

    function loftBridgeSpine(b, ib, frames, opts = {}) {
      const {
        archDrop = 1.45,
        archRise = 1.05,
        balustersPerSeg = 2,
        steppedTreads = false
      } = opts;

      const segs = frames.length - 1;
      const curbL = makeCurbProfile(-1), curbR = makeCurbProfile(1);
      const railL = makeRailProfile(-1), railR = makeRailProfile(1);
      const diagR = new THREE.Vector3(), diagF = new THREE.Vector3();

      for (let i = 0; i < segs; i++) {
        const f0 = frames[i], f1 = frames[i + 1];
        const sh = (i % 2 === 0) ? 1.03 : 0.94;
        const cStart = (i === 0), cEnd = (i === segs - 1);

        // 1. Standardized Deck Slab
        b.addLoft(f0, f1, PROF_SLAB, PROF_SLAB, 1, sh, cStart, cEnd);

        // Optional low-poly stepped treads on arched/sloped spans (inset inside curbs)
        if (steppedTreads && i > 0 && i < segs - 1) {
          const midP = f0.p.clone().lerp(f1.p, 0.5);
          const segL = Math.hypot(f1.p.x - f0.p.x, f1.p.z - f0.p.z);
          b.addBoxBasis(midP.x, Math.max(f0.p.y, f1.p.y) + 0.025, midP.z, f0.R, f0.F, CURB_IN * 1.92, 0.08, segL * 0.9, 0, sh * 1.05);
        }

        // 2. Left & Right Standardized Curbs & Handrails
        b.addLoft(f0, f1, curbL, curbL, 2, 1.02, cStart, cEnd);
        b.addLoft(f0, f1, curbR, curbR, 2, 1.02, cStart, cEnd);
        b.addLoft(f0, f1, railL, railL, 2, 1.06, cStart, cEnd);
        b.addLoft(f0, f1, railR, railR, 2, 1.06, cStart, cEnd);

        // 3. Center Glowing Inlay Strip
        ib.addLoft(f0, f1, PROF_INLAY, PROF_INLAY, 0, 1.0, false, false);

        // 4. Segmented Stone Under-Arch Rib
        const aOff0 = -SLAB_H - archDrop + Math.sin(f0.u * Math.PI) * archRise;
        const aOff1 = -SLAB_H - archDrop + Math.sin(f1.u * Math.PI) * archRise;
        const archP0 = [[-CURB_IN, aOff0], [CURB_IN, aOff0], [CURB_IN, -SLAB_H + 0.02], [-CURB_IN, -SLAB_H + 0.02]];
        const archP1 = [[-CURB_IN, aOff1], [CURB_IN, aOff1], [CURB_IN, -SLAB_H + 0.02], [-CURB_IN, -SLAB_H + 0.02]];
        b.addLoft(f0, f1, archP0, archP1, 0, (i % 2 === 0) ? 0.90 : 0.84, cStart, cEnd);

        // 5. Crisp 45°-Rotated Diamond Balusters along both curbs
        for (let k = 0; k < balustersPerSeg; k++) {
          const t = (k + 0.5) / balustersPerSeg;
          const bx = THREE.MathUtils.lerp(f0.p.x, f1.p.x, t);
          const by = THREE.MathUtils.lerp(f0.p.y, f1.p.y, t);
          const bz = THREE.MathUtils.lerp(f0.p.z, f1.p.z, t);
          const rx = THREE.MathUtils.lerp(f0.R.x, f1.R.x, t);
          const rz = THREE.MathUtils.lerp(f0.R.z, f1.R.z, t);

          // Rotate basis 45° horizontally for diamond-section balusters
          diagR.set(rx - rz, 0, rz + rx).normalize();
          diagF.set(-diagR.z, 0, diagR.x);

          const balH = RAIL_H - CURB_H - 0.12;
          for (const side of [-1, 1]) {
            b.addBoxBasis(
              bx + rx * (side * 2.38),
              by + CURB_H + balH * 0.5,
              bz + rz * (side * 2.38),
              diagR, diagF, 0.15, balH, 0.15, 2, 0.98
            );
          }
        }
      }
    }

    
const matBridge = (new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.68, metalness: 0.16, flatShading: true
    }));
    const matInlay = (new THREE.MeshStandardMaterial({
      color: 0xe0f2fe, emissive: 0x0ea5e9, emissiveIntensity: 1.55, roughness: 0.25, metalness: 0.3, flatShading: true
    }));
    const matLanternCore = (new THREE.MeshBasicMaterial({ color: 0x7dd3fc }));

    
matInlay.emissive.setHex(THEMES[activeThemeKey].inlay);
matLanternCore.color.setHex(THEMES[activeThemeKey].glow);
const sharedLanternOcta = new THREE.OctahedronGeometry(0.19,0);
const MODULES = {};
function registerModule(key, meta, b, ib, glows, ports) {
      // Stamp standardized flush port collars onto every connection socket!
      for (const p of ports) {
        b.addPortCollar(p.pos, p.dir);
      }

      const root = new THREE.Group();
      const mainGeo = b.build();
      const mainMesh = new THREE.Mesh(mainGeo, matBridge);
      mainMesh.castShadow = true;
      mainMesh.receiveShadow = true;
      root.add(mainMesh);

      let tris = mainGeo.attributes.position.count / 3;

      if (ib && ib.pos.length > 0) {
        const iGeo = new THREE.BufferGeometry();
        iGeo.setAttribute('position', new THREE.Float32BufferAttribute(ib.pos, 3));
        iGeo.computeVertexNormals();
        root.add(new THREE.Mesh(iGeo, matInlay));
        tris += iGeo.attributes.position.count / 3;
      }

      for (const gp of glows) {
        const gm = new THREE.Mesh(sharedLanternOcta, matLanternCore);
        gm.position.copy(gp);
        gm.scale.set(0.85, 1.35, 0.85);
        root.add(gm);
        tris += 8;
      }

      MODULES[key] = {
        key,
        name: meta.name,
        dims: meta.dims,
        tris: Math.round(tris),
        ports: ports.map(pt => ({
          name: pt.name,
          pos: pt.pos.clone(),
          dir: pt.dir.clone().normalize()
        })),
        prototype: root
      };
    }

    
if(standardModules){
// --- 1. STRAIGHT SPAN (12m) ---
    {
      const L = 12.0;
      const b = new BridgeGeoBuilder(), ib = new BridgeGeoBuilder(), glows = [];
      const frames = sampleSpineFrames(
        u => new THREE.Vector3(0, 0, -L * 0.5 + u * L), 6,
        new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, 1)
      );
      loftBridgeSpine(b, ib, frames, { archDrop: 1.55, archRise: 1.15, balustersPerSeg: 2 });

      const R = new THREE.Vector3(-1, 0, 0), F = new THREE.Vector3(0, 0, 1);
      b.addCutwaterPier(0, 0, R, F, -SLAB_H);
      b.addLantern(-2.38, CURB_H, 0, R, F, glows, 1.45);
      b.addLantern( 2.38, CURB_H, 0, R, F, glows, 1.45);

      registerModule('straight12', {
        name: '1. Straight Span (12m)', dims: 'L = 12.0m · W = 5.2m · 2 Ports'
      }, b, ib, glows, [
        { name: 'Back (-Z)',  pos: new THREE.Vector3(0, 0, -6.0), dir: new THREE.Vector3(0, 0, -1) },
        { name: 'Front (+Z)', pos: new THREE.Vector3(0, 0,  6.0), dir: new THREE.Vector3(0, 0,  1) }
      ]);
    }

    // --- 2. SHORT STRAIGHT LINK (6m) ---
    {
      const L = 6.0;
      const b = new BridgeGeoBuilder(), ib = new BridgeGeoBuilder(), glows = [];
      const frames = sampleSpineFrames(
        u => new THREE.Vector3(0, 0, -L * 0.5 + u * L), 3,
        new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, 1)
      );
      loftBridgeSpine(b, ib, frames, { archDrop: 1.15, archRise: 0.78, balustersPerSeg: 2 });

      const R = new THREE.Vector3(-1, 0, 0), F = new THREE.Vector3(0, 0, 1);
      b.addCutwaterPier(0, 0, R, F, -SLAB_H, 2.55, 1.15);

      registerModule('short6', {
        name: '2. Short Straight Link (6m)', dims: 'L = 6.0m · W = 5.2m · 2 Ports'
      }, b, ib, glows, [
        { name: 'Back (-Z)',  pos: new THREE.Vector3(0, 0, -3.0), dir: new THREE.Vector3(0, 0, -1) },
        { name: 'Front (+Z)', pos: new THREE.Vector3(0, 0,  3.0), dir: new THREE.Vector3(0, 0,  1) }
      ]);
    }

    // --- 3. 45° CURVE (R = 12m, Exact Arc & Tangent Math) ---
    {
      const R_ARC = 12.0, ANG = Math.PI * 0.25;
      const b = new BridgeGeoBuilder(), ib = new BridgeGeoBuilder(), glows = [];
      const curve45 = (u) => {
        const a = u * ANG;
        return new THREE.Vector3(R_ARC * (1 - Math.cos(a)), 0, R_ARC * Math.sin(a));
      };
      const endFwd = new THREE.Vector3(Math.sin(ANG), 0, Math.cos(ANG));
      const frames = sampleSpineFrames(curve45, 6, new THREE.Vector3(0, 0, 1), endFwd);
      loftBridgeSpine(b, ib, frames, { archDrop: 1.35, archRise: 0.95, balustersPerSeg: 2 });

      const midF = frames[3];
      b.addCutwaterPier(midF.p.x, midF.p.z, midF.R, midF.F, -SLAB_H);
      b.addLantern(midF.p.x + midF.R.x * 2.38, CURB_H, midF.p.z + midF.R.z * 2.38, midF.R, midF.F, glows, 1.5);

      registerModule('curve45', {
        name: '3. 45° Curve (R = 12m)', dims: 'R = 12.0m · 45° Arc · 2 Ports'
      }, b, ib, glows, [
        { name: 'Port A (0°)',  pos: new THREE.Vector3(0, 0, 0), dir: new THREE.Vector3(0, 0, -1) },
        { name: 'Port B (45°)', pos: curve45(1),                 dir: endFwd }
      ]);
    }

    // --- 4. 90° SWEEPING CURVE (R = 12m, Exact Quarter-Circle Math) ---
    {
      const R_ARC = 12.0, ANG = Math.PI * 0.5;
      const b = new BridgeGeoBuilder(), ib = new BridgeGeoBuilder(), glows = [];
      const curve90 = (u) => {
        const a = u * ANG;
        return new THREE.Vector3(R_ARC * (1 - Math.cos(a)), 0, R_ARC * Math.sin(a));
      };
      const endFwd = new THREE.Vector3(1, 0, 0); // Exact +X tangent at 90°
      const frames = sampleSpineFrames(curve90, 8, new THREE.Vector3(0, 0, 1), endFwd);
      loftBridgeSpine(b, ib, frames, { archDrop: 1.45, archRise: 1.05, balustersPerSeg: 1 });

      for (const f of [frames[2], frames[6]]) {
        b.addCutwaterPier(f.p.x, f.p.z, f.R, f.F, -SLAB_H);
        b.addLantern(f.p.x + f.R.x * 2.38, CURB_H, f.p.z + f.R.z * 2.38, f.R, f.F, glows, 1.55);
      }

      registerModule('curve90', {
        name: '4. 90° Sweeping Curve (R = 12m)', dims: 'R = 12.0m · 90° Arc · 2 Ports'
      }, b, ib, glows, [
        { name: 'Port A (0°)',  pos: new THREE.Vector3(0, 0, 0),     dir: new THREE.Vector3(0, 0, -1) },
        { name: 'Port B (90°)', pos: new THREE.Vector3(R_ARC, 0, R_ARC), dir: new THREE.Vector3(1, 0,  0) }
      ]);
    }

    // --- 5. S-CURVE OFFSET SPAN (16m Long, 6m Lateral Shift, Zero-Slope Parallel Ends) ---
    {
      const L = 16.0, SHIFT = 6.0;
      const b = new BridgeGeoBuilder(), ib = new BridgeGeoBuilder(), glows = [];
      const sCurveFn = (u) => new THREE.Vector3(
        SHIFT * 0.5 * (1 - Math.cos(u * Math.PI)),
        0,
        -8.0 + u * L
      );
      const frames = sampleSpineFrames(sCurveFn, 10, new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, 1));
      loftBridgeSpine(b, ib, frames, { archDrop: 1.45, archRise: 1.05, balustersPerSeg: 1 });

      const f1 = frames[3], f2 = frames[7];
      b.addCutwaterPier(f1.p.x, f1.p.z, f1.R, f1.F, -SLAB_H);
      b.addCutwaterPier(f2.p.x, f2.p.z, f2.R, f2.F, -SLAB_H);
      b.addLantern(f1.p.x + f1.R.x * 2.38, CURB_H, f1.p.z + f1.R.z * 2.38, f1.R, f1.F, glows, 1.5);
      b.addLantern(f2.p.x - f2.R.x * 2.38, CURB_H, f2.p.z - f2.R.z * 2.38, f2.R, f2.F, glows, 1.5);

      registerModule('scurve', {
        name: '5. S-Curve Offset Span (16m)', dims: 'L = 16.0m · Shift = +6.0m · 2 Ports'
      }, b, ib, glows, [
        { name: 'Entry (-Z)',  pos: new THREE.Vector3(0,     0, -8.0), dir: new THREE.Vector3(0, 0, -1) },
        { name: 'Offset (+Z)', pos: new THREE.Vector3(SHIFT, 0,  8.0), dir: new THREE.Vector3(0, 0,  1) }
      ]);
    }

    // --- 6. HIGH ARCHED HUMPBACK SPAN (16m, Both Ports Strictly at Y = 0.0m, +2.6m Crest) ---
    {
      const L = 16.0, HUMP = 2.60;
      const b = new BridgeGeoBuilder(), ib = new BridgeGeoBuilder(), glows = [];
      // Smooth raised cosine bell curve: y(0)=0, y'(0)=0, y(0.5)=+2.6m, y(1)=0, y'(1)=0 -> zero kink at ports!
      const archFn = (u) => new THREE.Vector3(
        0,
        HUMP * 0.5 * (1 - Math.cos(u * Math.PI * 2)),
        -8.0 + u * L
      );
      const frames = sampleSpineFrames(archFn, 10, new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, 1));
      loftBridgeSpine(b, ib, frames, { archDrop: 1.55, archRise: 1.25, balustersPerSeg: 1, steppedTreads: true });

      const R = new THREE.Vector3(-1, 0, 0), F = new THREE.Vector3(0, 0, 1);
      b.addCutwaterPier(0, -5.2, R, F, archFn(0.175).y - SLAB_H, 2.95, 1.6);
      b.addCutwaterPier(0,  5.2, R, F, archFn(0.825).y - SLAB_H, 2.95, 1.6);

      // Twin Crest Lanterns at apex (Z = 0, Y = +2.6m)
      b.addLantern(-2.38, HUMP + CURB_H, 0, R, F, glows, 1.65);
      b.addLantern( 2.38, HUMP + CURB_H, 0, R, F, glows, 1.65);

      registerModule('higharch', {
        name: '6. High Arched Span (16m)', dims: 'L = 16.0m · Crest +2.6m · Ports Y = 0'
      }, b, ib, glows, [
        { name: 'Back (-Z)',  pos: new THREE.Vector3(0, 0, -8.0), dir: new THREE.Vector3(0, 0, -1) },
        { name: 'Front (+Z)', pos: new THREE.Vector3(0, 0,  8.0), dir: new THREE.Vector3(0, 0,  1) }
      ]);
    }

    // --- 7. 4-WAY JUNCTION HUB (9.6m × 9.6m, 4 Cardinal Ports at ±4.8m, Y = 0.0m) ---
    {
      const H_HALF = 4.80; // Exact cardinal port distance from hub center (0,0,0)
      const b = new BridgeGeoBuilder(), ib = new BridgeGeoBuilder(), glows = [];
      const R_AXIS = new THREE.Vector3(1, 0, 0), F_AXIS = new THREE.Vector3(0, 0, 1);

      // Exact chamfered octagon vertices so N/S/E/W flat faces have width = DECK_W (5.20m) at ±4.80m!
      const oct = [
        [-HALF_W,  H_HALF], [ HALF_W,  H_HALF], // North (+Z) port edge
        [ H_HALF,  HALF_W], [ H_HALF, -HALF_W], // East (+X) port edge
        [ HALF_W, -H_HALF], [-HALF_W, -H_HALF], // South (-Z) port edge
        [-H_HALF, -HALF_W], [-H_HALF,  HALF_W]  // West (-X) port edge
      ];

      for (let i = 0; i < 8; i++) {
        const ni = (i + 1) % 8;
        const [x0, z0] = oct[i], [x1, z1] = oct[ni];

        // Top octagonal plaza deck at Y = 0.0m
        b.pushTri(0, 0.02, 0, x0, 0, z0, x1, 0, z1, 1, (i % 2 === 0) ? 1.04 : 0.96);
        // Bottom soffit & perimeter chamfered fascia
        b.pushTri(0, -SLAB_H - 0.14, 0, x1 * 0.96, -SLAB_H, z1 * 0.96, x0 * 0.96, -SLAB_H, z0 * 0.96, 0, 0.82);
        b.pushQuad([x0, 0, z0], [x1, 0, z1], [x1 * 0.96, -SLAB_H, z1 * 0.96], [x0 * 0.96, -SLAB_H, z0 * 0.96], 0, 0.94);

        // Diagonal chamfer edges (odd indices 1, 3, 5, 7) get solid stone parapets + railings, leaving 4 ports open!
        if (i % 2 === 1) {
          const mx = (x0 + x1) * 0.5, mz = (z0 + z1) * 0.5;
          const edgeLen = Math.hypot(x1 - x0, z1 - z0);
          const eF = new THREE.Vector3(x1 - x0, 0, z1 - z0).normalize();
          const eR = new THREE.Vector3(-eF.z, 0, eF.x);
          b.addBoxBasis(mx - eR.x * 0.18, CURB_H * 0.5, mz - eR.z * 0.18, eR, eF, 0.42, CURB_H, edgeLen, 2, 1.03);
          b.addBoxBasis(mx - eR.x * 0.18, RAIL_H - 0.065, mz - eR.z * 0.18, eR, eF, 0.24, 0.13, edgeLen, 2, 1.08);
          b.addBoxBasis(mx - eR.x * 0.18, CURB_H + (RAIL_H - CURB_H) * 0.5, mz - eR.z * 0.18, eR, eF, 0.18, RAIL_H - CURB_H - 0.12, 0.18, 2, 0.98);
        }
      }

      // Glowing Compass Medallion + 4-Way Cross Inlay meeting every port's INLAY_W = 0.68m
      ib.addBoxBasis(0, 0.018, 0, R_AXIS, F_AXIS, INLAY_W, 0.03, H_HALF * 2, 0, 1.0);
      ib.addBoxBasis(0, 0.018, 0, R_AXIS, F_AXIS, H_HALF * 2, 0.03, INLAY_W, 0, 1.0);
      for (let i = 0; i < 8; i++) {
        const a0 = (i / 8) * Math.PI * 2, a1 = ((i + 1) / 8) * Math.PI * 2;
        ib.pushTri(0, 0.075, 0, Math.sin(a0) * 1.35, 0.035, Math.cos(a0) * 1.35, Math.sin(a1) * 1.35, 0.035, Math.cos(a1) * 1.35, 0, 1.0);
      }

      // 4 Tall Corner Obelisk Pillars + Open Low-Poly Pagoda Frame
      const pOff = 3.05, roofY = 4.15;
      for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const px = sx * pOff, pz = sz * pOff;
        b.addBoxBasis(px, 0.30, pz, R_AXIS, F_AXIS, 0.64, 0.60, 0.64, 2, 1.03, 0.88);
        b.addBoxBasis(px, 2.25, pz, R_AXIS, F_AXIS, 0.36, 3.35, 0.36, 0, 0.96, 0.84);
        glows.push(new THREE.Vector3(px * 0.88, 3.35, pz * 0.88));
      }
      // Open Perimeter Canopy Beams + Crown Finial
      b.addBoxBasis(0, 3.85, -pOff, R_AXIS, F_AXIS, pOff * 2 + 0.65, 0.26, 0.34, 2, 1.05);
      b.addBoxBasis(0, 3.85,  pOff, R_AXIS, F_AXIS, pOff * 2 + 0.65, 0.26, 0.34, 2, 1.05);
      b.addBoxBasis(-pOff, 3.85, 0, R_AXIS, F_AXIS, 0.34, 0.26, pOff * 2 + 0.65, 2, 1.05);
      b.addBoxBasis( pOff, 3.85, 0, R_AXIS, F_AXIS, 0.34, 0.26, pOff * 2 + 0.65, 2, 1.05);

      const diagR = new THREE.Vector3(0.7071, 0, 0.7071), diagF = new THREE.Vector3(-0.7071, 0, 0.7071);
      b.addBoxBasis(0, roofY, 0, diagR, diagF, 6.8, 0.24, 6.8, 1, 1.02, 0.56);
      b.addBoxBasis(0, roofY + 0.52, 0, R_AXIS, F_AXIS, 3.0, 0.80, 3.0, 2, 1.08, 0.12);
      glows.push(new THREE.Vector3(0, roofY + 1.12, 0));

      // Central Cluster Pier down to Y = -5.5m
      b.addCutwaterPier(0, 0, R_AXIS, F_AXIS, -SLAB_H - 0.1, 3.25, 3.25);

      registerModule('hub4', {
        name: '7. 4-Way Junction Hub (9.6m)', dims: '9.6m × 9.6m · 4 Cardinal Ports'
      }, b, ib, glows, [
        { name: 'North (+Z)', pos: new THREE.Vector3(0,      0,  H_HALF), dir: new THREE.Vector3( 0, 0,  1) },
        { name: 'East (+X)',  pos: new THREE.Vector3(H_HALF, 0,  0),      dir: new THREE.Vector3( 1, 0,  0) },
        { name: 'South (-Z)', pos: new THREE.Vector3(0,      0, -H_HALF), dir: new THREE.Vector3( 0, 0, -1) },
        { name: 'West (-X)',  pos: new THREE.Vector3(-H_HALF,0,  0),      dir: new THREE.Vector3(-1, 0,  0) }
      ]);
    }

    // --- 8. END RAMP / GATE TERMINUS (8m, 1 Bridge Port at (0,0,+4) Y=0 Sloping to (0,-1.6,-4)) ---
    {
      const L = 8.0, DROP_Y = -1.60;
      const b = new BridgeGeoBuilder(), ib = new BridgeGeoBuilder(), glows = [];
      // Smooth ease-in-out ramp from ground threshold (0, -1.6, -4) up to bridge port (0, 0, +4)
      const rampFn = (u) => new THREE.Vector3(
        0,
        THREE.MathUtils.lerp(DROP_Y, 0.0, u * u * (3 - 2 * u)),
        -4.0 + u * L
      );
      const frames = sampleSpineFrames(rampFn, 6, new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, 1));
      loftBridgeSpine(b, ib, frames, { archDrop: 0.95, archRise: 0.45, balustersPerSeg: 1, steppedTreads: true });

      const R = new THREE.Vector3(-1, 0, 0), F = new THREE.Vector3(0, 0, 1);
      // Flared Stone Wing-Walls + Twin Guardian Gate Pillars at Ground Threshold (Z = -3.5m)
      for (const side of [-1, 1]) {
        b.addBoxBasis(side * 2.95, DROP_Y + 0.45, -3.2, R, F, 0.85, 1.65, 1.85, 0, 0.95, 0.82);
        b.addBoxBasis(side * 2.68, DROP_Y + 1.35, -3.65, R, F, 0.68, 2.45, 0.68, 2, 1.05, 0.84);
        b.addBoxBasis(side * 2.68, DROP_Y + 2.75, -3.65, R, F, 0.92, 0.24, 0.92, 2, 1.10, 0.46);
        glows.push(new THREE.Vector3(side * 2.68, DROP_Y + 3.08, -3.65));
      }
      // Support Pier near upper bridge port (Z = +2.4m) + Ground Plinth Footing at Z = -3.2m
      b.addCutwaterPier(0, 2.4, R, F, -SLAB_H - 0.12, 2.65, 1.35);
      b.addCutwaterPier(0, -3.0, R, F, DROP_Y - SLAB_H, 2.85, 1.55);

      registerModule('ramp8', {
        name: '8. End Ramp / Gate Terminus (8m)', dims: 'L = 8.0m · Drop -1.6m · 1 Bridge Port'
      }, b, ib, glows, [
        { name: 'Bridge Socket (+Z)', pos: new THREE.Vector3(0, 0, 4.0), dir: new THREE.Vector3(0, 0, 1) }
      ]);
    }

    
}
// Adaptive spans use the supplied kit's exact loft, curb, railing, inlay,
// diamond baluster, cutwater pier and lantern geometry, on surveyed road sockets.
function buildSpan(points) {
 if(points.length<2)throw new Error("Bridge span needs both bank sockets");
 const b=new BridgeGeoBuilder(),ib=new BridgeGeoBuilder(),glows=[];
 const frames=points.map((p,i)=>{
  const a=points[Math.max(0,i-1)],z=points[Math.min(points.length-1,i+1)];
  const F=new THREE.Vector3(z.x-a.x,0,z.z-a.z).normalize();
  return {p:new THREE.Vector3(p.x,p.y,p.z),F,R:new THREE.Vector3(-F.z,0,F.x),u:i/(points.length-1)};
 });
 loftBridgeSpine(b,ib,frames,{archDrop:1.55,archRise:1.15,balustersPerSeg:2});
 let distance=0;
 for(let i=1;i<frames.length-1;i++){
  distance+=frames[i].p.distanceTo(frames[i-1].p);
  if(distance<9)continue;
  distance=0;const f=frames[i];
  // The source pier extends 5.5m below zero; build it in local height coordinates then translate.
  const pier=new BridgeGeoBuilder();
  pier.addCutwaterPier(f.p.x,f.p.z,f.R,f.F,-SLAB_H);
  for(let j=1;j<pier.pos.length;j+=3)pier.pos[j]+=f.p.y;
  b.pos.push(...pier.pos);b.roles.push(...pier.roles);b.shades.push(...pier.shades);
  for(const side of [-1,1])b.addLantern(f.p.x+f.R.x*2.38*side,f.p.y+CURB_H,f.p.z+f.R.z*2.38*side,f.R,f.F,glows);
 }
 const key="adaptive-"+Object.keys(MODULES).length;
 registerModule(key,{name:"Adapted water crossing",dims:"5.2m deck"},b,ib,glows,[
 {name:"entry",pos:frames[0].p,dir:frames[0].F.clone().negate()},
 {name:"exit",pos:frames.at(-1).p,dir:frames.at(-1).F}]);
 const root=MODULES[key].prototype;
 delete MODULES[key];
 const floors=[],colliders=[];
 const floorMat=new THREE.MeshBasicMaterial({visible:false,side:THREE.DoubleSide});
 const coords=[];
 for(let i=0;i<frames.length-1;i++){
  const a=frames[i],z=frames[i+1];
  const pt=(f,s)=>[f.p.x+f.R.x*s*CURB_IN,f.p.y+0.034,f.p.z+f.R.z*s*CURB_IN];
  coords.push(...pt(a,-1),...pt(z,-1),...pt(z,1),...pt(a,-1),...pt(z,1),...pt(a,1));
  for(const side of [-1,1]){
   const x=a.p.x+a.R.x*side*2.38,z0=a.p.z+a.R.z*side*2.38;
   const x1=z.p.x+z.R.x*side*2.38,z1=z.p.z+z.R.z*side*2.38;
   const length=Math.hypot(x1-x,z1-z0);
   const rail=new THREE.Mesh(new THREE.BoxGeometry(.44,1.12+Math.abs(z.p.y-a.p.y),length+.06),floorMat);
   rail.position.set((x+x1)/2,(a.p.y+z.p.y)/2+.56,(z0+z1)/2);
   rail.rotation.y=Math.atan2(x1-x,z1-z0);root.add(rail);colliders.push(rail);
  }
 }
 const geo=new THREE.BufferGeometry();geo.setAttribute("position",new THREE.Float32BufferAttribute(coords,3));geo.computeVertexNormals();
 const floor=new THREE.Mesh(geo,floorMat);root.add(floor);floors.push(floor);
 root.name="owner-modular-water-bridge";root.updateMatrixWorld(true);
 return {root,floors,colliders};
}
return {modules:MODULES,buildSpan};
}
