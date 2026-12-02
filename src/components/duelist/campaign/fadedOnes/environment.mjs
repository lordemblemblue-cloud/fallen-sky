// Source: owner-supplied The Faded Ones studio inspector, 2026-12-02.
// Geometry intake only. No DOM inspector, external imports, renderer or animation loop.
// Coordinate contract: authored (x,y,z-up) -> Three (x,z,-y).
export function buildFadedOnesEnvironment(THREE) {
  const root = new THREE.Group();
  root.name = 'DA_FadedOnes';
    function toThreePos(wx, wy, wz) {
      return new THREE.Vector3(wx, wz, -wy);
    }
    function toWorldPos(vec3) {
      return { x: vec3.x, y: -vec3.z, z: vec3.y };
    }
    function setWorldPos(obj, wx, wy, wz) {
      obj.position.set(wx, wz, -wy);
    }

    // ============================================================================
    // 2. PROCEDURAL PBR TEXTURE ATLAS GENERATOR (512x512 Canvas Textures)
    // ============================================================================
    function createTextures() {
      const makeCanvasTex = (drawFn, repeatX = 1, repeatY = 1) => {
        const c = document.createElement('canvas');
        c.width = 512;
        c.height = 512;
        const ctx = c.getContext('2d');
        drawFn(ctx, 512, 512);
        const t = new THREE.CanvasTexture(c);
        t.wrapS = THREE.RepeatWrapping;
        t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(repeatX, repeatY);
        t.anisotropy = 4;
        return t;
      };

      const tex = {};
      tex.steelPanel = makeCanvasTex((ctx, w, h) => {
        ctx.fillStyle = '#252e3a';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#11161d';
        ctx.lineWidth = 6;
        ctx.strokeRect(4, 4, w - 8, h - 8);
        ctx.fillStyle = '#0f172a';
        for (let x = 24; x < w; x += 64) {
          ctx.fillRect(x, 18, 5, 5);
          ctx.fillRect(x, h - 23, 5, 5);
        }
      }, 4, 2);

      tex.steelBump = makeCanvasTex((ctx, w, h) => {
        ctx.fillStyle = '#808080';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#303030';
        ctx.lineWidth = 8;
        ctx.strokeRect(4, 4, w - 8, h - 8);
      }, 4, 2);

      tex.corrugated = makeCanvasTex((ctx, w, h) => {
        for (let x = 0; x < w; x += 32) {
          ctx.fillStyle = (x / 32) % 2 === 0 ? '#64748b' : '#475569';
          ctx.fillRect(x, 0, 16, h);
          ctx.fillStyle = '#334155';
          ctx.fillRect(x + 16, 0, 16, h);
        }
      }, 6, 2);

      tex.corrugatedBump = makeCanvasTex((ctx, w, h) => {
        for (let x = 0; x < w; x += 32) {
          ctx.fillStyle = '#d0d0d0';
          ctx.fillRect(x, 0, 16, h);
          ctx.fillStyle = '#404040';
          ctx.fillRect(x + 16, 0, 16, h);
        }
      }, 6, 2);

      tex.concrete = makeCanvasTex((ctx, w, h) => {
        ctx.fillStyle = '#4b5563';
        ctx.fillRect(0, 0, w, h);
        for (let i = 0; i < 2400; i++) {
          ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.08)';
          ctx.fillRect(Math.random() * w, Math.random() * h, 3, 3);
        }
      }, 8, 4);

      tex.hangarFloor = makeCanvasTex((ctx, w, h) => {
        ctx.fillStyle = '#2d3540';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#181e26';
        ctx.lineWidth = 4;
        ctx.strokeRect(2, 2, w - 4, h - 4);
        for (let i = 0; i < 1200; i++) {
          ctx.fillStyle = 'rgba(0,0,0,0.06)';
          ctx.fillRect(Math.random() * w, Math.random() * h, 4, 4);
        }
      }, 16, 11);

      tex.asphalt = makeCanvasTex((ctx, w, h) => {
        ctx.fillStyle = '#181e27';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = 'rgba(56, 189, 248, 0.08)';
        ctx.beginPath();
        ctx.ellipse(220, 260, 140, 75, 0.2, 0, Math.PI * 2);
        ctx.fill();
      }, 6, 5);

      tex.epoxy = makeCanvasTex((ctx, w, h) => {
        ctx.fillStyle = '#1e2733';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#eab308';
        ctx.lineWidth = 6;
        ctx.strokeRect(18, 0, w - 36, h);
      }, 1, 6);

      tex.diamondBump = makeCanvasTex((ctx, w, h) => {
        ctx.fillStyle = '#606060';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#e0e0e0';
        for (let y = 0; y < h; y += 32) {
          for (let x = 0; x < w; x += 32) {
            ctx.fillRect(x + 8, y + 12, 14, 5);
            ctx.fillRect(x + 20, y + 24, 5, 14);
          }
        }
      }, 8, 8);

      tex.galvanized = makeCanvasTex((ctx, w, h) => {
        ctx.fillStyle = '#8b99a8';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#526071';
        ctx.lineWidth = 5;
        ctx.strokeRect(4, 4, w - 8, h - 8);
      }, 4, 2);

      tex.hazard = makeCanvasTex((ctx, w, h) => {
        ctx.fillStyle = '#eab308';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#111827';
        for (let i = -h; i < w + h; i += 64) {
          ctx.beginPath();
          ctx.moveTo(i, 0);
          ctx.lineTo(i + 32, 0);
          ctx.lineTo(i - h + 32, h);
          ctx.lineTo(i - h, h);
          ctx.closePath();
          ctx.fill();
        }
      }, 6, 1);

      tex.marble = makeCanvasTex((ctx, w, h) => {
        ctx.fillStyle = '#141922';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.16)';
        ctx.lineWidth = 3;
        for (let i = 0; i < 14; i++) {
          ctx.beginPath();
          ctx.moveTo(0, Math.random() * h);
          ctx.bezierCurveTo(w * 0.3, Math.random() * h, w * 0.7, Math.random() * h, w, Math.random() * h);
          ctx.stroke();
        }
        ctx.strokeStyle = '#090d14';
        ctx.lineWidth = 4;
        ctx.strokeRect(2, 2, w - 4, h - 4);
      }, 4, 4);

      tex.darkWood = makeCanvasTex((ctx, w, h) => {
        ctx.fillStyle = '#2c1e16';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        for (let y = 0; y < h; y += 12) ctx.fillRect(0, y, w, 4);
      }, 2, 2);

      tex.rainGlass = makeCanvasTex((ctx, w, h) => {
        ctx.fillStyle = 'rgba(30, 58, 95, 0.35)';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.28)';
        ctx.lineWidth = 1.5;
        for (let i = 0; i < 160; i++) {
          const rx = Math.random() * w;
          const ry = Math.random() * h;
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx - 4, ry + 28 + Math.random() * 45);
          ctx.stroke();
        }
      }, 3, 1);

      return tex;
    }
    const tex = createTextures();
    const mats = {
      steelPanel: new THREE.MeshStandardMaterial({ map: tex.steelPanel, bumpMap: tex.steelBump, bumpScale: 0.02, roughness: 0.48, metalness: 0.78 }),
      steelPanelAlt: new THREE.MeshStandardMaterial({ color: 0x334155, map: tex.steelPanel, bumpMap: tex.steelBump, bumpScale: 0.02, roughness: 0.42, metalness: 0.82 }),
      brushedSteel: new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.32, metalness: 0.88 }),
      darkIron: new THREE.MeshStandardMaterial({ color: 0x181f29, roughness: 0.55, metalness: 0.84 }),
      corrugatedGray: new THREE.MeshStandardMaterial({ color: 0x475569, map: tex.corrugated, bumpMap: tex.corrugatedBump, bumpScale: 0.03, roughness: 0.52, metalness: 0.72 }),
      corrugatedBlue: new THREE.MeshStandardMaterial({ color: 0x1e3a5f, map: tex.corrugated, bumpMap: tex.corrugatedBump, bumpScale: 0.03, roughness: 0.55, metalness: 0.65 }),
      corrugatedGreen: new THREE.MeshStandardMaterial({ color: 0x243b2c, map: tex.corrugated, bumpMap: tex.corrugatedBump, bumpScale: 0.03, roughness: 0.58, metalness: 0.6 }),
      corrugatedBrown: new THREE.MeshStandardMaterial({ color: 0x4a3326, map: tex.corrugated, bumpMap: tex.corrugatedBump, bumpScale: 0.03, roughness: 0.62, metalness: 0.58 }),
      concrete: new THREE.MeshStandardMaterial({ color: 0x64748b, map: tex.concrete, roughness: 0.86, metalness: 0.06 }),
      hangarFloor: new THREE.MeshStandardMaterial({ map: tex.hangarFloor, roughness: 0.54, metalness: 0.18 }),
      wetAsphalt: new THREE.MeshStandardMaterial({ map: tex.asphalt, roughness: 0.28, metalness: 0.25 }),
      epoxyFloor: new THREE.MeshStandardMaterial({ map: tex.epoxy, roughness: 0.36, metalness: 0.22 }),
      adminResin: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.34, metalness: 0.28 }),
      diamondPlate: new THREE.MeshStandardMaterial({ color: 0x334155, bumpMap: tex.diamondBump, bumpScale: 0.025, roughness: 0.44, metalness: 0.8 }),
      galvanized: new THREE.MeshStandardMaterial({ map: tex.galvanized, roughness: 0.34, metalness: 0.88, side: THREE.DoubleSide }),
      hazard: new THREE.MeshStandardMaterial({ map: tex.hazard, roughness: 0.5, metalness: 0.3 }),
      marbleFloor: new THREE.MeshStandardMaterial({ map: tex.marble, roughness: 0.22, metalness: 0.15 }),
      marbleAccent: new THREE.MeshStandardMaterial({ color: 0x0f172a, map: tex.marble, roughness: 0.26, metalness: 0.22 }),
      darkWood: new THREE.MeshStandardMaterial({ map: tex.darkWood, roughness: 0.48, metalness: 0.08 }),
      goldBrass: new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.28, metalness: 0.88 }),
      glass: new THREE.MeshPhysicalMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.34, roughness: 0.12, metalness: 0.1 }),
      smokedGlass: new THREE.MeshPhysicalMaterial({ color: 0x1e293b, transparent: true, opacity: 0.48, roughness: 0.14, metalness: 0.2 }),
      rainWindow: new THREE.MeshPhysicalMaterial({ map: tex.rainGlass, transparent: true, opacity: 0.58, roughness: 0.15, side: THREE.DoubleSide }),
      shatteredGlass: new THREE.MeshBasicMaterial({ color: 0x38bdf8, wireframe: true, transparent: true, opacity: 0.32 }),
      fenceMesh: new THREE.MeshStandardMaterial({ color: 0x475569, wireframe: true, roughness: 0.5, metalness: 0.8 }),
      lightCool: new THREE.MeshBasicMaterial({ color: 0xe0f2fe }),
      lightCyan: new THREE.MeshBasicMaterial({ color: 0x22d3ee }),
      lightAmber: new THREE.MeshBasicMaterial({ color: 0xf59e0b }),
      lightRed: new THREE.MeshBasicMaterial({ color: 0xef4444 }),
      lightGreen: new THREE.MeshBasicMaterial({ color: 0x10b981 }),
      codefenGlow: new THREE.MeshStandardMaterial({ color: 0x7c3aed, emissive: 0x6d28d9, emissiveIntensity: 1.8, roughness: 0.2 })
    };

    const colliders = [];
    // A sloped solid has exact authored top/bottom at the queried horizontal coordinate.
    const slopeSolids = [];
    const inspectableMeshes = [];
    const roofCutawayObjects = [];
    const allBuiltMeshes = [];

    const layers = {};
    const layerOrder = [
      { id: '01_Exterior_Courtyard', label: '01 Exterior Courtyard (40×32m)' },
      { id: '02_Reinforced_Entrance', label: '02 Reinforced Entrance' },
      { id: '03_Service_Hallway', label: '03 Service Hallway (28m)' },
      { id: '04_Vent_Chamber_Network', label: '04 Vent Chamber & 40m Ducts' },
      { id: '05_Main_Hangar_Shell', label: '05 Hangar Shell (96×64×24m)' },
      { id: '06_Overhead_Cranes', label: '06 Overhead Cranes (×2)' },
      { id: '07_Cargo_Containers', label: '07 ISO Containers (×21)' },
      { id: '08_Codefen_Storage', label: '08 Codefen Restricted Storage' },
      { id: '09_Guard_Disguise_Room', label: '09 Guard Disguise Room (8×6m)' },
      { id: '10_Catwalks_Z7_2m', label: '10 Catwalks & Stairs (Z+7.2m)' },
      { id: '11_Admin_Corridor_Vent_Z7', label: '11 Admin Corridor & Vent (Z+7.2m)' },
      { id: '12_Service_Elevator_Shaft', label: '12 Service Elevator (Z+7.2↔12m)' },
      { id: '13_Exec_Reception_SecOps', label: '13 Exec Reception & SecOps (Z+12m)' },
      { id: '14_Cranes_Executive_Suite', label: '14 Crane Executive Suite (28×20m)' },
      { id: '15_Aircraft_Platform_Z0', label: '15 Aircraft Platform (96×44m, Z0)' },
      { id: '16_Lower_City_Street_Zm12', label: '16 Lower Street & Viaduct (Z-12m)' },
      { id: '17_Platform_Shelter_Booth', label: '17 Shelter & Control Booth (Z+3.5m)' },
      { id: '18_South_Hangar_Doors', label: '18 South Bay Doors (24×14m & 8×6m)' },
      { id: '19_Story_Combat_Markers', label: '19 Story, Escape & Combat Markers' },
      { id: '20_Hover_Motorcycle_Garage', label: '20 Hover Bike Garage (22×14×6m)' },
      { id: '21_Descending_Ramp_80m', label: '21 Descending Ramp (80×10m, 15%)' },
      { id: '22_Industrial_Escape_Street', label: '22 Pursuit Street & Bridges (~300m)' },
      { id: '23_Rendezvous_Location', label: '23 Final Rendezvous (42×36m)' }
    ];

    layerOrder.forEach(item => {
      const grp = new THREE.Group();
      grp.name = item.id;
      root.add(grp);
      layers[item.id] = { ...item, group: grp, visible: true };
    });

    function addWorldBox(layerId, x1, x2, y1, y2, z1, z2, mat, opts = {}) {
      const dx = Math.abs(x2 - x1);
      const dy = Math.abs(y2 - y1);
      const dz = Math.abs(z2 - z1);
      const cx = (x1 + x2) * 0.5;
      const cy = (y1 + y2) * 0.5;
      const cz = (z1 + z2) * 0.5;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(dx, dz, dy), mat);
      setWorldPos(mesh, cx, cy, cz);
      mesh.castShadow = opts.castShadow !== false;
      mesh.receiveShadow = opts.receiveShadow !== false;
      mesh.userData = {
        name: opts.name || `${layerId}_Box`,
        zone: layers[layerId]?.label || layerId,
        layerId,
        matLabel: opts.matLabel || 'Industrial PBR',
        interactAction: opts.interactAction || null
      };
      const targetParent = opts.parent || layers[layerId].group;
      targetParent.add(mesh);
      inspectableMeshes.push(mesh);
      allBuiltMeshes.push(mesh);
      if (opts.isRoof) roofCutawayObjects.push(mesh);
      if (opts.collide !== false) {
        colliders.push({
          id: opts.colliderId || null, name: mesh.userData.name, layerId,
          active: true,
          minX: Math.min(x1, x2), maxX: Math.max(x1, x2),
          minY: Math.min(y1, y2), maxY: Math.max(y1, y2),
          minZ: Math.min(z1, z2), maxZ: Math.max(z1, z2)
        });
      }
      return mesh;
    }

    function addPointLight(layerId, wx, wy, wz, color, intensity = 14, distance = 18) {
      const pl = new THREE.PointLight(color, intensity, distance, 1.5);
      setWorldPos(pl, wx, wy, wz);
      layers[layerId].group.add(pl);
      return pl;
    }

    function addSlopeBox(layerId, x1, x2, y1, y2, topStart, topEnd, thickness, axis, mat, name) {
      const length = axis === 'x' ? x2-x1 : y2-y1;
      const rise = topEnd-topStart;
      const angle = Math.atan2(rise,length);
      const depth = thickness * Math.cos(angle);
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(axis==='x'?Math.hypot(length,rise):x2-x1, depth, axis==='y'?Math.hypot(length,rise):y2-y1),mat);
      // Shift centre along the surface normal so the top face has the specified endpoints.
      const offset = depth * Math.sin(angle)/2;
      setWorldPos(mesh,(x1+x2)/2+(axis==='x'?offset:0),(y1+y2)/2+(axis==='y'?offset:0),(topStart+topEnd)/2-depth*Math.cos(angle)/2);
      if(axis==='x') mesh.rotation.z=angle; else mesh.rotation.x=angle;
      mesh.name=name; mesh.userData={name,layerId,zone:layers[layerId].label}; mesh.receiveShadow=true;
      layers[layerId].group.add(mesh); inspectableMeshes.push(mesh); allBuiltMeshes.push(mesh);
      const solid={name,layerId,active:true,minX:x1,maxX:x2,minY:y1,maxY:y2,minZ:Math.min(topStart,topEnd)-thickness,maxZ:Math.max(topStart,topEnd),slope:{axis,start:axis==='x'?x1:y1,end:axis==='x'?x2:y2,topStart,topEnd,thickness}};
      colliders.push(solid); slopeSolids.push(solid); return mesh;
    }

    function buildStairFlight(x1, y1, z1, x2, y2, z2, width, baseName, layerId = '17_Platform_Shelter_Booth') {
      const steps = Math.max(6, Math.round(Math.abs(z2 - z1) / 0.22));
      const alongX = Math.abs(x2 - x1) >= Math.abs(y2 - y1);
      for (let i = 0; i < steps; i++) {
        const t0 = i / steps, t1 = (i + 1) / steps;
        const sx1 = x1 + (x2 - x1) * t0, sx2 = x1 + (x2 - x1) * t1;
        const sy1 = y1 + (y2 - y1) * t0, sy2 = y1 + (y2 - y1) * t1;
        const szTop = z1 + (z2 - z1) * t1;
        if (alongX) {
          addWorldBox(layerId, sx1, sx2, y1 - width * 0.5, y1 + width * 0.5, szTop - 0.18, szTop, mats.diamondPlate, {
            name: `${baseName}_Step_${i + 1}`
          });
        } else {
          addWorldBox(layerId, x1 - width * 0.5, x1 + width * 0.5, sy1, sy2, szTop - 0.18, szTop, mats.diamondPlate, {
            name: `${baseName}_Step_${i + 1}`
          });
        }
      }
    }

    function buildVentSegment(x1, x2, y1, y2, z1, z2, openings = {}, name = 'Vent_Duct', layerId = '04_Vent_Chamber_Network') {
      const t = 0.08;
      addWorldBox(layerId, x1, x2, y1, y2, z1 - t, z1, mats.galvanized, { name: `${name}_Floor` });
      addWorldBox(layerId, x1, x2, y1, y2, z2, z2 + t, mats.galvanized, { name: `${name}_Roof`, isRoof: true });
      if (!openings.west) addWorldBox(layerId, x1 - t, x1, y1, y2, z1, z2, mats.galvanized, { name: `${name}_Wall_W` });
      if (!openings.east) addWorldBox(layerId, x2, x2 + t, y1, y2, z1, z2, mats.galvanized, { name: `${name}_Wall_E` });
      if (!openings.south) addWorldBox(layerId, x1, x2, y1 - t, y1, z1, z2, mats.galvanized, { name: `${name}_Wall_S` });
      if (!openings.north) addWorldBox(layerId, x1, x2, y2, y2 + t, z1, z2, mats.galvanized, { name: `${name}_Wall_N` });
    }

    // ============================================================================
    // 4. LAYER 01: EXTERIOR STARTING COURTYARD (40×32m: X -30..10m, Y -12.5..19.5m)
    // ============================================================================
    addWorldBox('01_Exterior_Courtyard', -30, 10, -12.5, 19.5, -0.4, 0, mats.wetAsphalt, {
      name: 'Courtyard_Asphalt_Ground (40×32m)', matLabel: 'Rain-Slicked Industrial Asphalt', castShadow: false
    });
    // Perimeter Concrete Plinths (1.2m) & Dark Graphite Cladding Walls
    addWorldBox('01_Exterior_Courtyard', -30.5, -30.0, -12.5, 19.5, 0, 1.2, mats.concrete, { name: 'Courtyard_West_Concrete_Plinth' });
    addWorldBox('01_Exterior_Courtyard', -30.5, -30.0, -12.5, 19.5, 1.2, 8.0, mats.steelPanel, { name: 'Courtyard_West_Cladding_Wall' });
    addWorldBox('01_Exterior_Courtyard', -30.0, 10.0, -13.0, -12.5, 0, 1.2, mats.concrete, { name: 'Courtyard_South_Concrete_Plinth' });
    addWorldBox('01_Exterior_Courtyard', -30.0, 10.0, -13.0, -12.5, 1.2, 8.0, mats.steelPanel, { name: 'Courtyard_South_Cladding_Wall' });
    addWorldBox('01_Exterior_Courtyard', 9.5, 10.0, -12.5, 19.5, 0, 1.2, mats.concrete, { name: 'Courtyard_East_Concrete_Plinth' });
    addWorldBox('01_Exterior_Courtyard', 9.5, 10.0, -12.5, 19.5, 1.2, 8.0, mats.steelPanel, { name: 'Courtyard_East_Cladding_Wall' });
    // Facility North Wall flanking Reinforced Entrance (X: -10m, Y: 19.5m)
    addWorldBox('01_Exterior_Courtyard', -30.0, -11.3, 19.5, 20.1, 0, 8.0, mats.steelPanel, { name: 'Facility_North_Facade_W' });
    addWorldBox('01_Exterior_Courtyard', -8.7, 10.0, 19.5, 20.1, 0, 8.0, mats.steelPanel, { name: 'Facility_North_Facade_E' });
    addWorldBox('01_Exterior_Courtyard', -11.3, -8.7, 19.5, 20.1, 3.2, 8.0, mats.steelPanel, { name: 'Facility_North_Facade_Header' });

    // Courtyard Industrial Props (Electrical Cabinets, Cargo Pallets, Bollards)
    for (const [bx, by] of [[-12.2, 16.0], [-7.8, 16.0], [-12.2, 12.0], [-7.8, 12.0]]) {
      addWorldBox('01_Exterior_Courtyard', bx - 0.12, bx + 0.12, by - 0.12, by + 0.12, 0, 1.05, mats.hazard, { name: 'Courtyard_Safety_Bollard' });
    }
    addWorldBox('01_Exterior_Courtyard', -24.0, -21.5, 18.6, 19.4, 0, 2.2, mats.brushedSteel, { name: 'Exterior_HV_Electrical_Cabinet' });
    addWorldBox('01_Exterior_Courtyard', -19.5, -17.0, 4.0, 5.6, 0, 1.4, mats.corrugatedBrown, { name: 'Courtyard_Cargo_Pallet_Stack' });
    addPointLight('01_Exterior_Courtyard', -10.0, 14.0, 5.8, 0x93c5fd, 24, 28);

    // ============================================================================
    // 5. LAYER 02: REINFORCED PERSONNEL ENTRANCE (2.6×3.2m at X: -10m, Y: 19.5m)
    // ============================================================================
    addWorldBox('02_Reinforced_Entrance', -11.45, -11.3, 19.35, 20.15, 0, 3.35, mats.darkIron, { name: 'Blast_Door_Frame_W' });
    addWorldBox('02_Reinforced_Entrance', -8.7, -8.55, 19.35, 20.15, 0, 3.35, mats.darkIron, { name: 'Blast_Door_Frame_E' });
    addWorldBox('02_Reinforced_Entrance', -11.8, -8.2, 18.1, 19.5, 3.35, 3.6, mats.darkIron, { name: 'Entrance_Rain_Canopy' });

    const doorLeafLeft = addWorldBox('02_Reinforced_Entrance', -11.3, -10.01, 19.42, 19.58, 0.02, 3.18, mats.steelPanelAlt, {
      name: 'Blast_Door_Leaf_Left (1300×3200mm)', colliderId: 'blastDoor', interactAction: 'blastDoor'
    });
    const doorLeafRight = addWorldBox('02_Reinforced_Entrance', -9.99, -8.7, 19.42, 19.58, 0.02, 3.18, mats.steelPanelAlt, {
      name: 'Blast_Door_Leaf_Right (1300×3200mm)', colliderId: 'blastDoor', interactAction: 'blastDoor'
    });
    const accessStatusMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    addWorldBox('02_Reinforced_Entrance', -8.35, -8.05, 19.38, 19.48, 1.15, 1.55, accessStatusMat, {
      name: 'Entrance_RFID_Access_Panel', collide: false, castShadow: false, interactAction: 'blastDoor'
    });

    // ============================================================================
    // 6. LAYER 03: MAIN SERVICE HALLWAY (28m × 4.5m × 4.2m: X -12.25..-7.75m, Y 19.5..47.5m)
    // ============================================================================
    addWorldBox('03_Service_Hallway', -12.25, -7.75, 19.5, 47.5, -0.2, 0, mats.epoxyFloor, { name: 'Service_Hallway_Epoxy_Floor (28×4.5m)' });
    addWorldBox('03_Service_Hallway', -12.25, -7.75, 19.5, 47.5, 4.2, 4.45, mats.steelPanel, { name: 'Service_Hallway_Ceiling', isRoof: true });
    addWorldBox('03_Service_Hallway', -12.5, -12.25, 19.5, 47.5, 0, 4.2, mats.steelPanelAlt, { name: 'Service_Hallway_West_Wall' });
    addWorldBox('03_Service_Hallway', -7.75, -7.5, 19.5, 47.5, 0, 4.2, mats.steelPanelAlt, { name: 'Service_Hallway_East_Wall' });
    for (const hy of [24, 33, 42]) {
      addPointLight('03_Service_Hallway', -10.0, hy, 3.85, 0xdbeafe, 14, 16);
    }

    // ============================================================================
    // 7. LAYER 04: VENTILATION ACCESS CHAMBER (5×4m) & ~40m GALVANIZED SHAFT NETWORK
    // ============================================================================
    addWorldBox('04_Vent_Chamber_Network', -12.5, -7.5, 47.5, 51.5, -0.2, 0, mats.diamondPlate, { name: 'Vent_Chamber_Floor (5×4m)' });
    addWorldBox('04_Vent_Chamber_Network', -12.5, -7.5, 47.5, 51.5, 4.0, 4.25, mats.steelPanel, { name: 'Vent_Chamber_Ceiling', isRoof: true });
    addWorldBox('04_Vent_Chamber_Network', -12.7, -12.5, 47.5, 51.5, 0, 4.0, mats.steelPanel, { name: 'Vent_Chamber_West_Wall' });
    addWorldBox('04_Vent_Chamber_Network', -7.5, -7.3, 47.5, 51.5, 0, 4.0, mats.steelPanel, { name: 'Vent_Chamber_East_Wall' });
    // Climbing Cabinet beneath 1.8×1.8m Vent Opening (Z: 1.4..3.2m at X: -9.5..-7.7m, Y: 51.4m)
    addWorldBox('04_Vent_Chamber_Network', -9.6, -7.6, 50.3, 51.35, 0, 1.38, mats.brushedSteel, {
      name: 'HVAC_Climbing_Cabinet (Z+1.38m)', matLabel: 'Heavy Steel Equipment Cabinet'
    });

    const ventGrilleGroup = new THREE.Group();
    setWorldPos(ventGrilleGroup, -8.6, 51.38, 2.3);
    layers['04_Vent_Chamber_Network'].group.add(ventGrilleGroup);
    const ventGrillePlate = new THREE.Mesh(new THREE.BoxGeometry(1.78, 1.78, 0.08), mats.galvanized);
    ventGrillePlate.userData = {
      name: 'DA_M01_PrimaryVentGrille (1800×1800mm)', zone: layers['04_Vent_Chamber_Network'].label,
      layerId: '04_Vent_Chamber_Network', matLabel: 'Removable Louvered Vent Grille', interactAction: 'ventGrille'
    };
    ventGrilleGroup.add(ventGrillePlate);
    inspectableMeshes.push(ventGrillePlate);
    colliders.push({ id: 'ventGrille', active: true, minX: -9.5, maxX: -7.7, minY: 51.2, maxY: 51.6, minZ: 1.4, maxZ: 3.2 });

    // Galvanized Shaft Route -> Northwestern Hangar Ledge (X: 8.0m, Y: 52.0m, Z: +3.2m)
    // Raise the first duct over 8.7m, ending at a level corner instead of a 1.8m discontinuity.
    const primaryVentLayer='04_Vent_Chamber_Network';
    addSlopeBox(primaryVentLayer,-9.5,-7.7,51.5,60.2,1.4,3.2,.08,'y',mats.galvanized,'PrimaryVent_Incline_Floor');
    addSlopeBox(primaryVentLayer,-9.5,-7.7,51.5,60.2,3.28,5.08,.08,'y',mats.galvanized,'PrimaryVent_Incline_Roof');
    addWorldBox(primaryVentLayer,-9.58,-9.5,51.5,60.2,1.32,5.08,mats.galvanized,{name:'PrimaryVent_Incline_West'});
    addWorldBox(primaryVentLayer,-7.7,-7.62,51.5,60.2,1.32,5.08,mats.galvanized,{name:'PrimaryVent_Incline_East'});
    buildVentSegment(-9.5,-7.7,60.2,62,3.2,5.0,{south:true,east:true},'PrimaryVent_Turn',primaryVentLayer);
    // Continuous climb cabinet-to-duct floor: retain explicit climb animation for the 1.38m cabinet.
    addWorldBox(primaryVentLayer,-9.5,-7.7,51.35,51.5,1.32,1.4,mats.galvanized,{name:'PrimaryVent_Entry_Threshold'});
    buildVentSegment(-7.7,7.1,60.2,62.0,3.2,5.0,{west:true,east:true},'Vent_Shaft_Leg2_East',primaryVentLayer);
    buildVentSegment(7.1,8.9,60.2,62.0,3.2,5.0,{west:true,south:true},'PrimaryVent_Exit_Turn',primaryVentLayer);
    buildVentSegment(7.1, 8.9, 52.0, 60.2, 3.2, 5.0, { north: true, south: true }, 'Vent_Shaft_Leg3_HangarExit', '04_Vent_Chamber_Network');
    // Northwestern Maintenance Ledge inside Hangar at (X: 8.0m, Y: 52.0m, Z: +3.2m)
    addWorldBox('04_Vent_Chamber_Network', 5.0, 11.0, 48.5, 52.0, 2.95, 3.2, mats.diamondPlate, {
      name: 'NW_Hangar_Vent_Exit_Ledge (Z+3.2m)'
    });
    addPointLight('04_Vent_Chamber_Network', -10.0, 49.5, 3.6, 0xfef3c7, 12, 12);

    // ============================================================================
    // 8. LAYER 05: MAIN INDUSTRIAL HANGAR SHELL (96×64×24m: X 0..96m, Y 0..64m, Z 0..24m)
    // ============================================================================
    addWorldBox('05_Main_Hangar_Shell', 0, 96, 0, 64, -0.5, 0, mats.hangarFloor, {
      name: 'Main_Hangar_Concrete_Floor (96×64m)', matLabel: '6m-Grid Industrial Concrete', castShadow: false
    });
    addWorldBox('05_Main_Hangar_Shell', 0, 96, 0, 64, 24.0, 24.5, mats.corrugatedGray, {
      name: 'Main_Hangar_Roof_Deck (Z+24.0m)', isRoof: true
    });
    // North, West, East & South Structural Hangar Walls (Preserving Door & Window Openings)
    addWorldBox('05_Main_Hangar_Shell', 0, 96, 64.0, 64.5, 0, 24.0, mats.corrugatedGray, { name: 'Hangar_North_Wall (96m)' });
    // Frame a real 1.96m wide duct penetration at the west wall.
    addWorldBox('05_Main_Hangar_Shell',-.5,0,0,60.12,0,24,mats.corrugatedGray,{name:'Hangar_West_Wall_S'});
    addWorldBox('05_Main_Hangar_Shell',-.5,0,62.08,64,0,24,mats.corrugatedGray,{name:'Hangar_West_Wall_N'});
    addWorldBox('05_Main_Hangar_Shell',-.5,0,60.12,62.08,0,3.12,mats.corrugatedGray,{name:'Hangar_Vent_Aperture_Sill'});
    addWorldBox('05_Main_Hangar_Shell',-.5,0,60.12,62.08,5.08,24,mats.corrugatedGray,{name:'Hangar_Vent_Aperture_Header'});
    // East Wall (with 24×14m Main Aircraft Bay Opening at Y: 20..44m, Z: 0..14m)
    addWorldBox('05_Main_Hangar_Shell', 96.0, 96.5, 0, 20.0, 0, 24.0, mats.corrugatedGray, { name: 'Hangar_East_Wall_S' });
    // The office shares this exterior east wall. Cut a real exterior escape opening.
    addWorldBox('05_Main_Hangar_Shell',96,96.5,44,50,0,24,mats.corrugatedGray,{name:'Hangar_East_Wall_N_S'});
    addWorldBox('05_Main_Hangar_Shell',96,96.5,54,64,0,24,mats.corrugatedGray,{name:'Hangar_East_Wall_N_N'});
    addWorldBox('05_Main_Hangar_Shell',96,96.5,50,54,0,12,mats.corrugatedGray,{name:'Office_Exterior_Window_Sill'});
    addWorldBox('05_Main_Hangar_Shell',96,96.5,50,54,16.2,24,mats.corrugatedGray,{name:'Office_Exterior_Window_Header'});
    addWorldBox('05_Main_Hangar_Shell', 96.0, 96.5, 20.0, 44.0, 14.0, 24.0, mats.corrugatedGray, { name: 'Hangar_East_Bay_Header' });
    // South Wall (with openings for 24×14m South Bay X:34..58, 8×6m Cargo X:20..28, Personnel Doors & Crane Panoramic Window)
    addWorldBox('05_Main_Hangar_Shell', 0, 15.0, -0.4, 0, 0, 24.0, mats.corrugatedGray, { name: 'Hangar_South_Wall_FarW' });
    addWorldBox('05_Main_Hangar_Shell', 17.0, 20.0, -0.4, 0, 0, 24.0, mats.corrugatedGray, { name: 'Hangar_South_Wall_MidW' });
    addWorldBox('05_Main_Hangar_Shell', 20.0, 28.0, -0.4, 0, 6.0, 24.0, mats.corrugatedGray, { name: 'Hangar_South_Cargo_Header' });
    addWorldBox('05_Main_Hangar_Shell', 28.0, 34.0, -0.4, 0, 0, 24.0, mats.corrugatedGray, { name: 'Hangar_South_Pier_W' });
    addWorldBox('05_Main_Hangar_Shell', 34.0, 58.0, -0.4, 0, 14.0, 24.0, mats.corrugatedGray, { name: 'Hangar_South_Primary_Header' });
    addWorldBox('05_Main_Hangar_Shell', 58.0, 64.0, -0.4, 0, 0, 24.0, mats.corrugatedGray, { name: 'Hangar_South_Pier_E' });
    addWorldBox('05_Main_Hangar_Shell', 66.0, 96.0, -0.4, 0, 0, 24.0, mats.corrugatedGray, { name: 'Hangar_South_Wall_FarE' });
    addWorldBox('05_Main_Hangar_Shell',15,17,-.4,0,2.8,24,mats.corrugatedGray,{name:'Hangar_Personnel_Header_W'});
    addWorldBox('05_Main_Hangar_Shell',64,66,-.4,0,2.8,24,mats.corrugatedGray,{name:'Hangar_Personnel_Header_E'});

    // East Main Aircraft Door Leaves (24×14m at X: 96.0m)
    const aircraftDoorS = addWorldBox('05_Main_Hangar_Shell', 95.85, 96.15, 20.0, 31.98, 0.02, 13.98, mats.steelPanelAlt, {
      name: 'East_Aircraft_Door_Leaf_S (12×14m)', colliderId: 'eastBayDoor', interactAction: 'aircraftDoor'
    });
    const aircraftDoorN = addWorldBox('05_Main_Hangar_Shell', 95.85, 96.15, 32.02, 44.0, 0.02, 13.98, mats.steelPanelAlt, {
      name: 'East_Aircraft_Door_Leaf_N (12×14m)', colliderId: 'eastBayDoor', interactAction: 'aircraftDoor'
    });

    // Load-Bearing Steel Columns every 12m & Roof Trusses
    for (let cx = 12; cx <= 84; cx += 12) {
      addWorldBox('05_Main_Hangar_Shell', cx - 0.45, cx + 0.45, 0.1, 1.0, 0, 24.0, mats.darkIron, { name: `Hangar_Column_S_X${cx}` });
      addWorldBox('05_Main_Hangar_Shell', cx - 0.45, cx + 0.45, 63.0, 63.9, 0, 24.0, mats.darkIron, { name: `Hangar_Column_N_X${cx}` });
      addWorldBox('05_Main_Hangar_Shell', cx - 0.35, cx + 0.35, 0.5, 63.5, 21.8, 23.8, mats.darkIron, { name: `Hangar_Roof_Truss_X${cx}`, collide: false, isRoof: true });
    }
    addPointLight('05_Main_Hangar_Shell', 32, 32, 20, 0xdbeafe, 65, 75);
    addPointLight('05_Main_Hangar_Shell', 68, 32, 20, 0xdbeafe, 65, 75);

    // ============================================================================
    // 9. LAYER 06: OVERHEAD CARGO CRANES (×2 Traversable Bridges)
    // ============================================================================
    function createOverheadCrane(wx, label) {
      const grp = new THREE.Group();
      setWorldPos(grp, wx, 32, 19.8);
      layers['06_Overhead_Cranes'].group.add(grp);
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.1, 61.0), mats.hazard);
      bridge.userData = { name: label, zone: layers['06_Overhead_Cranes'].label, layerId: '06_Overhead_Cranes', matLabel: 'Structural Yellow Crane Girder' };
      grp.add(bridge);
      inspectableMeshes.push(bridge);
      const trolley = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.4, 3.2), mats.darkIron);
      trolley.position.set(0, -0.6, 0);
      grp.add(trolley);
      return grp;
    }
    const crane01 = createOverheadCrane(22.0, 'Overhead_Bridge_Crane_01');
    const crane02 = createOverheadCrane(66.0, 'Overhead_Bridge_Crane_02');

    // ============================================================================
    // 10. LAYER 07: MODULAR SHIPPING CONTAINERS (×21 Preserving 32×24m Central Arena)
    // ============================================================================
    const containers = [
      [18, 42, 6.1, 2.44, 2.59, mats.corrugatedBlue, 'ISO_01_6m_Blue'],
      [18, 42, 6.1, 2.44, 5.18, mats.corrugatedGray, 'ISO_02_6m_Stacked', 2.59],
      [25, 44, 12.2, 2.44, 2.59, mats.corrugatedGreen, 'ISO_03_12m_Green'],
      [38, 48, 12.2, 2.44, 2.59, mats.corrugatedBrown, 'ISO_04_12m_Brown'],
      [52, 48, 12.2, 2.44, 2.59, mats.corrugatedBlue, 'ISO_05_12m_ConvoCover'],
      [52, 48, 12.2, 2.44, 5.18, mats.corrugatedGray, 'ISO_06_12m_Upper', 2.59],
      [22, 25, 6.1, 2.44, 2.59, mats.corrugatedGray, 'ISO_07_6m_WestCover'],
      [22, 16, 6.1, 2.44, 2.59, mats.corrugatedBlue, 'ISO_08_6m_SW'],
      [66, 32, 6.1, 2.44, 2.59, mats.corrugatedGreen, 'ISO_09_6m_EastCover'],
      [74, 26, 12.2, 2.44, 2.59, mats.corrugatedBrown, 'ISO_10_12m_SE'],
      [74, 18, 12.2, 2.44, 2.59, mats.corrugatedGray, 'ISO_11_12m_SE2'],
      [16, 8, 12.2, 2.44, 2.59, mats.corrugatedGreen, 'ISO_12_12m_SouthW'],
      [74, 8, 12.2, 2.44, 2.59, mats.corrugatedBlue, 'ISO_13_12m_SouthE']
    ];
    containers.forEach(([cx, cy, len, wid, topZ, mat, cname, baseZ = 0]) => {
      addWorldBox('07_Cargo_Containers', cx - len * 0.5, cx + len * 0.5, cy - wid * 0.5, cy + wid * 0.5, baseZ, topZ, mat, {
        name: cname, matLabel: 'Corrugated ISO Freight Steel'
      });
    });
    // Crane Conversation Staging Desk behind ISO_05_12m_ConvoCover (X: 51.8m, Y: 45.5m)
    addWorldBox('07_Cargo_Containers', 50.8, 52.8, 45.0, 46.0, 0, 0.95, mats.darkIron, { name: 'Crane_Convo_Manifest_Desk' });

    // ============================================================================
    // 11. LAYER 08: RESTRICTED CODEFEN STORAGE (24×20m: X 68..92m, Y 40..60m)
    // ============================================================================
    addWorldBox('08_Codefen_Storage', 68.0, 92.0, 40.0, 60.0, 0.01, 0.04, mats.diamondPlate, {
      name: 'Codefen_Restricted_Floor_Zone (24×20m)', collide: false
    });
    addWorldBox('08_Codefen_Storage', 68.0, 92.0, 39.85, 40.15, 0, 3.4, mats.fenceMesh, { name: 'Codefen_Security_Fence_South' });
    addWorldBox('08_Codefen_Storage', 67.85, 68.15, 48.0, 60.0, 0, 3.4, mats.fenceMesh, { name: 'Codefen_Security_Fence_West_N' });
    addWorldBox('08_Codefen_Storage', 67.85, 68.15, 40.0, 44.0, 0, 3.4, mats.fenceMesh, { name: 'Codefen_Security_Fence_West_S' });
    const codefenGate = addWorldBox('08_Codefen_Storage', 67.9, 68.1, 44.0, 48.0, 0.02, 3.2, mats.steelPanelAlt, {
      name: 'Codefen_Sliding_Security_Gate (4.0m)', colliderId: 'codefenGate', interactAction: 'codefenGate'
    });
    // Storage Racks & Inspection Table
    for (const rx of [75.0, 81.0, 88.0]) {
      addWorldBox('08_Codefen_Storage', rx - 0.7, rx + 0.7, 52.0, 58.0, 0, 2.8, mats.darkIron, { name: `Codefen_Storage_Rack_X${rx}` });
    }
    addWorldBox('08_Codefen_Storage', 83.6, 85.4, 49.55, 50.45, 0, 0.95, mats.darkIron, { name: 'Codefen_Inspection_Table (1.8×0.9×0.95m)' });

    // DA_M02_CodefenSampleCase & DA_M02_CodefenSample
    const sampleCaseBase = addWorldBox('08_Codefen_Storage', 83.9, 85.1, 49.65, 50.35, 0.95, 1.38, mats.steelPanelAlt, {
      name: 'DA_M02_CodefenSampleCase_Base', interactAction: 'sampleCase'
    });
    const sampleCaseLidGroup = new THREE.Group();
    setWorldPos(sampleCaseLidGroup, 84.5, 50.35, 1.38);
    layers['08_Codefen_Storage'].group.add(sampleCaseLidGroup);
    const sampleCaseLid = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.22, 0.7), mats.brushedSteel);
    sampleCaseLid.position.set(0, 0.11, 0.35);
    sampleCaseLid.userData = {
      name: 'DA_M02_CodefenSampleCase (1.2×0.7×0.65m)', zone: layers['08_Codefen_Storage'].label,
      layerId: '08_Codefen_Storage', matLabel: 'Reinforced Composite Transport Case', interactAction: 'sampleCase'
    };
    sampleCaseLidGroup.add(sampleCaseLid);
    inspectableMeshes.push(sampleCaseLid);

    const m2SampleCanister = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.18, 12), mats.codefenGlow);
    setWorldPos(m2SampleCanister, 84.5, 50.0, 1.42);
    m2SampleCanister.rotation.z = Math.PI * 0.5;
    m2SampleCanister.userData = {
      name: 'DA_M02_CodefenSample (180×50mm)', zone: layers['08_Codefen_Storage'].label,
      layerId: '08_Codefen_Storage', matLabel: 'Frosted Violet-Blue Codefen Canister', interactAction: 'm2Sample'
    };
    layers['08_Codefen_Storage'].group.add(m2SampleCanister);
    inspectableMeshes.push(m2SampleCanister);
    addPointLight('08_Codefen_Storage', 80.0, 50.0, 6.5, 0xa855f7, 18, 22);

    // ============================================================================
    // 12. LAYER 09: GUARD DISGUISE PREPARATION ROOM (8×6m: X 14..22m, Y 54..60m)
    // ============================================================================
    addWorldBox('09_Guard_Disguise_Room', 14.0, 22.0, 54.0, 60.0, 0.01, 0.04, mats.diamondPlate, { name: 'Disguise_Room_Floor (8×6m)', collide: false });
    addWorldBox('09_Guard_Disguise_Room', 14.0, 22.0, 54.0, 60.0, 3.6, 3.8, mats.steelPanel, { name: 'Disguise_Room_Ceiling', isRoof: true });
    addWorldBox('09_Guard_Disguise_Room', 14.0, 14.2, 54.0, 60.0, 0, 3.6, mats.steelPanelAlt, { name: 'Disguise_Room_West_Wall' });
    addWorldBox('09_Guard_Disguise_Room', 21.8, 22.0, 54.0, 60.0, 0, 3.6, mats.steelPanelAlt, { name: 'Disguise_Room_East_Wall' });
    addWorldBox('09_Guard_Disguise_Room', 16.0, 22.0, 53.8, 54.0, 0, 3.6, mats.steelPanelAlt, { name: 'Disguise_Room_South_Wall' });
    const disguiseLockers = [];
    for (let i = 0; i < 4; i++) {
      const lx = 15.2 + i * 1.1;
      addWorldBox('09_Guard_Disguise_Room', lx - 0.45, lx + 0.45, 59.1, 59.7, 0, 2.1, mats.steelPanel, { name: `Disguise_Locker_Body_${i + 1}` });
      const lDoor = addWorldBox('09_Guard_Disguise_Room', lx - 0.42, lx + 0.42, 59.02, 59.09, 0.05, 2.05, mats.brushedSteel, {
        name: i === 1 ? 'DA_M01_DisguiseLocker_Aya' : `Disguise_Locker_Door_${i + 1}`, collide: false, interactAction: 'lockers'
      });
      disguiseLockers.push(lDoor);
    }

    // ============================================================================
    // 13. LAYER 10: SECOND-FLOOR CATWALK NETWORK (Z +7.2m) & STAIRCASES
    // ============================================================================
    // Split deck above the stairs so the ascending player is not blocked by its underside.
    addWorldBox('10_Catwalks_Z7_2m',1,4.5,4,36,7,7.2,mats.diamondPlate,{name:'West_Catwalk_South'});
    addWorldBox('10_Catwalks_Z7_2m',1,4.5,48,63,7,7.2,mats.diamondPlate,{name:'West_Catwalk_North'});
    addWorldBox('10_Catwalks_Z7_2m',1,1.8,36,48,7,7.2,mats.diamondPlate,{name:'West_Catwalk_Stair_Outer_Trim'});
    addWorldBox('10_Catwalks_Z7_2m',3.8,4.5,36,48,7,7.2,mats.diamondPlate,{name:'West_Catwalk_Stair_Inner_Trim'});
    addWorldBox('10_Catwalks_Z7_2m', 1.0, 95.0, 1.0, 4.5, 7.0, 7.2, mats.diamondPlate, { name: 'South_Perimeter_Catwalk (Z+7.2m)' });
    addWorldBox('10_Catwalks_Z7_2m',91.5,95,4,12,7,7.2,mats.diamondPlate,{name:'East_Catwalk_South'});
    addWorldBox('10_Catwalks_Z7_2m',91.5,95,24,43,7,7.2,mats.diamondPlate,{name:'East_Catwalk_North'});
    addWorldBox('10_Catwalks_Z7_2m',91.5,92.2,12,24,7,7.2,mats.diamondPlate,{name:'East_Catwalk_Stair_Inner_Trim'});
    addWorldBox('10_Catwalks_Z7_2m',94.2,95,12,24,7,7.2,mats.diamondPlate,{name:'East_Catwalk_Stair_Outer_Trim'});
    // Safety Railings (1.15m tall)
    addWorldBox('10_Catwalks_Z7_2m', 4.35, 4.5, 4.5, 59.8, 7.2, 8.35, mats.hazard, { name: 'West_Catwalk_Railing' });
    addWorldBox('10_Catwalks_Z7_2m', 4.5, 91.5, 4.35, 4.5, 7.2, 8.35, mats.hazard, { name: 'South_Catwalk_Railing' });
    addWorldBox('10_Catwalks_Z7_2m', 91.5, 91.65, 4.5, 43.0, 7.2, 8.35, mats.hazard, { name: 'East_Catwalk_Railing' });
    // Connecting Staircases (NW Vent Ledge -> Floor, NW Floor -> Catwalk, SE Floor -> Catwalk)
    buildStairFlight(8.0, 48.5, 3.2, 8.0, 42.5, 0.0, 1.8, 'NW_Vent_Ledge_Stair', '10_Catwalks_Z7_2m');
    buildStairFlight(2.8, 36.0, 0.0, 2.8, 48.0, 7.2, 2.0, 'NW_Catwalk_Access_Stair', '10_Catwalks_Z7_2m');
    buildStairFlight(93.2, 24.0, 0.0, 93.2, 12.0, 7.2, 2.0, 'SE_Catwalk_Access_Stair', '10_Catwalks_Z7_2m');

    // ============================================================================
    // 14. LAYER 11: ADMIN SERVICE ENTRANCE & CORRIDOR + SECONDARY VENT (Z +7.2m)
    // ============================================================================
    const adminAccessDoor = addWorldBox('11_Admin_Corridor_Vent_Z7', 1.9, 2.1, 60.6, 63.4, 7.2, 10.3, mats.brushedSteel, {
      name: 'Admin_Service_Door (2.8×3.1m)', colliderId: 'adminDoor', interactAction: 'adminDoor'
    });
    addWorldBox('11_Admin_Corridor_Vent_Z7', 2.0, 20.0, 60.0, 64.0, 7.0, 7.2, mats.adminResin, { name: 'Admin_Service_Corridor_Floor (18×4m)' });
    addWorldBox('11_Admin_Corridor_Vent_Z7', 2.0, 20.0, 60.0, 64.0, 11.0, 11.2, mats.steelPanel, { name: 'Admin_Service_Corridor_Ceiling', isRoof: true });
    addWorldBox('11_Admin_Corridor_Vent_Z7', 2.0, 20.0, 59.8, 60.0, 7.2, 11.0, mats.steelPanelAlt, { name: 'Admin_Corridor_South_Wall' });
    // Short interior sill ramp to the 0.6m elevated secondary vent.
    addSlopeBox('11_Admin_Corridor_Vent_Z7',17,20,61.1,62.9,7.2,7.8,.18,'x',mats.diamondPlate,'Admin_Vent_Entry_Ramp');

    const adminVentGrille = addWorldBox('11_Admin_Corridor_Vent_Z7', 19.95, 20.05, 61.1, 62.9, 7.8, 9.6, mats.galvanized, {
      name: 'Admin_Secondary_Vent_Grille', colliderId: 'adminVent', interactAction: 'adminVent'
    });
    buildVentSegment(20.0, 28.0, 61.1, 62.9, 7.8, 9.6, { west: true, east: true }, 'Admin_Secondary_Vent_Shaft', '11_Admin_Corridor_Vent_Z7');

    // ============================================================================
    // 15. LAYER 12: SERVICE ELEVATOR LOBBY & ACTIVE CABIN ELEV-01 (Z +7.2m ↔ Z +12.0m)
    // ============================================================================
    // Keep the floor out of the moving cabin's footprint; a static deck must not bridge its shaft.
    addWorldBox('12_Service_Elevator_Shaft',28,32.25,57,64,7,7.2,mats.diamondPlate,{name:'Elevator_Lobby_West_Deck'});
    addSlopeBox('12_Service_Elevator_Shaft',28,31,61.1,62.9,7.8,7.2,.18,'x',mats.diamondPlate,'Admin_Vent_Exit_Ramp');
    addWorldBox('12_Service_Elevator_Shaft',32.25,36,57,60,7,7.2,mats.diamondPlate,{name:'Elevator_Lobby_South_Deck'});
    addWorldBox('12_Service_Elevator_Shaft',35.75,36,60,64,7,7.2,mats.diamondPlate,{name:'Elevator_Lobby_East_Trim'});
    addWorldBox('12_Service_Elevator_Shaft',35.75,36,60,64,11.75,12,mats.diamondPlate,{name:'Elevator_Upper_Threshold'});
    addWorldBox('12_Service_Elevator_Shaft', 28.0, 36.0, 56.8, 57.0, 7.2, 16.0, mats.steelPanel, { name: 'Elevator_Lobby_South_Wall' });
    addWorldBox('12_Service_Elevator_Shaft', 32.0, 36.0, 57.0, 60.0, 7.2, 16.0, mats.darkIron, { name: 'Disabled_Elevator_Shaft_ELEV02' });

    const elevatorCabinGroup = new THREE.Group();
    setWorldPos(elevatorCabinGroup, 34.0, 62.0, 7.2);
    layers['12_Service_Elevator_Shaft'].group.add(elevatorCabinGroup);
    const elevFloorMesh = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.24, 4.0), mats.diamondPlate);
    elevFloorMesh.position.set(0, -0.12, 0);
    elevFloorMesh.userData = {
      name: 'DA_M01_ServiceElevator (ELEV-01)', zone: layers['12_Service_Elevator_Shaft'].label,
      layerId: '12_Service_Elevator_Shaft', matLabel: 'Brushed Stainless Elevator Deck', interactAction: 'elevator'
    };
    elevatorCabinGroup.add(elevFloorMesh);
    inspectableMeshes.push(elevFloorMesh);
    const elevRoofMesh = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.16, 4.0), mats.brushedSteel);
    elevRoofMesh.position.set(0, 3.0, 0);
    elevatorCabinGroup.add(elevRoofMesh);
    const elevWallN = new THREE.Mesh(new THREE.BoxGeometry(3.5, 3.0, 0.14), mats.brushedSteel);
    elevWallN.position.set(0, 1.5, -1.93);
    elevatorCabinGroup.add(elevWallN);
    const elevWallS = new THREE.Mesh(new THREE.BoxGeometry(3.5, 3.0, 0.14), mats.brushedSteel);
    elevWallS.position.set(0, 1.5, 1.93);
    elevatorCabinGroup.add(elevWallS);
    const elevCollider = { id: 'elevatorFloor', active: true, minX: 32.25, maxX: 35.75, minY: 60.0, maxY: 64.0, minZ: 6.9, maxZ: 7.2 };
    colliders.push(elevCollider);
    const elevatorShell=[
      {id:'elevatorRoof',active:true,minX:32.25,maxX:35.75,minY:60,maxY:64,minZ:10.12,maxZ:10.28},
      {id:'elevatorNorth',active:true,minX:32.25,maxX:35.75,minY:63.86,maxY:64,minZ:7.2,maxZ:10.2},
      {id:'elevatorSouth',active:true,minX:32.25,maxX:35.75,minY:60,maxY:60.14,minZ:7.2,maxZ:10.2}
    ];
    colliders.push(...elevatorShell);

    // ============================================================================
    // 16. LAYER 13: EXECUTIVE RECEPTION & CORRIDOR + SECURITY ROOMS (Z +12.0m)
    // ============================================================================
    addWorldBox('13_Exec_Reception_SecOps', 36.0, 48.0, 56.0, 64.0, 11.75, 12.0, mats.marbleFloor, { name: 'Executive_Reception_Marble_Floor (12×8m)' });
    addWorldBox('13_Exec_Reception_SecOps', 36.0, 68.0, 56.0, 64.0, 16.0, 16.3, mats.steelPanel, { name: 'Executive_Wing_Ceiling (Z+16m)', isRoof: true });
    addWorldBox('13_Exec_Reception_SecOps', 36.0, 48.0, 55.8, 56.0, 12.0, 16.0, mats.smokedGlass, { name: 'Reception_Hangar_Overlook_Glass' });
    addWorldBox('13_Exec_Reception_SecOps', 40.5, 44.5, 59.0, 60.2, 12.0, 13.1, mats.marbleAccent, { name: 'Executive_Reception_Desk' });
    // Executive Corridor (20×5m: X 48..68m, Y 59..64m, Z +12.0m) & Dual Security Rooms (6×5m)
    addWorldBox('13_Exec_Reception_SecOps', 48.0, 68.0, 59.0, 64.0, 11.75, 12.0, mats.marbleFloor, { name: 'Executive_Corridor_Floor (20×5m)' });
    addWorldBox('13_Exec_Reception_SecOps', 48.0, 68.0, 58.85, 59.0, 12.0, 16.0, mats.smokedGlass, { name: 'Exec_Corridor_Hangar_Window' });
    addWorldBox('13_Exec_Reception_SecOps', 48.0, 60.0, 53.5, 59.0, 11.75, 12.0, mats.adminResin, { name: 'Security_Ops_Rooms_A_B_Floor' });
    addWorldBox('13_Exec_Reception_SecOps', 53.9, 54.1, 53.5, 59.0, 12.0, 16.0, mats.steelPanelAlt, { name: 'SecOps_Divider_Wall' });
    addWorldBox('13_Exec_Reception_SecOps', 48.0, 60.0, 53.3, 53.5, 12.0, 16.0, mats.smokedGlass, { name: 'SecOps_South_Overlook_Glass' });
    addWorldBox('13_Exec_Reception_SecOps', 49.5, 52.5, 55.2, 56.2, 12.0, 12.85, mats.darkIron, { name: 'SecOps_A_Surveillance_Console' });
    addWorldBox('13_Exec_Reception_SecOps', 55.5, 58.5, 55.2, 56.2, 12.0, 12.85, mats.darkIron, { name: 'SecOps_B_Surveillance_Console' });

    // ============================================================================
    // 17. LAYER 14: CRANE'S EXECUTIVE SUITE (28×20m: X 68..96m, Y 44..64m, Z +12.0m)
    // ============================================================================
    const craneOfficeDoor = addWorldBox('14_Cranes_Executive_Suite', 67.9, 68.1, 60.0, 63.0, 12.0, 15.5, mats.darkIron, {
      name: 'Cranes_Executive_Door (3.0×3.5m)', colliderId: 'craneDoor', interactAction: 'craneDoor'
    });
    addWorldBox('14_Cranes_Executive_Suite', 68.0, 96.0, 44.0, 64.0, 11.75, 12.0, mats.marbleFloor, { name: 'Cranes_Executive_Marble_Floor (28×20m)' });
    addWorldBox('14_Cranes_Executive_Suite', 68.0, 96.0, 44.0, 64.0, 17.0, 17.35, mats.darkWood, { name: 'Cranes_Executive_Ceiling (Z+17m)', isRoof: true });
    addWorldBox('14_Cranes_Executive_Suite', 68.0, 68.2, 44.0, 60.0, 12.0, 17.0, mats.smokedGlass, { name: 'Cranes_Office_West_Hangar_Glass' });
    // Adjacent Private Meeting Room (8×6m: X 68..76m, Y 52..58m)
    addWorldBox('14_Cranes_Executive_Suite', 75.85, 76.0, 52.0, 58.0, 12.0, 17.0, mats.smokedGlass, { name: 'Private_Meeting_Room_Partition' });
    addWorldBox('14_Cranes_Executive_Suite', 70.0, 74.2, 54.3, 55.7, 12.0, 12.78, mats.darkWood, { name: 'Executive_Conference_Table' });

    // Executive Desk (3.0×1.2×0.8m) & Intelligence Terminal (DA_M01_CraneOfficeTerminal)
    addWorldBox('14_Cranes_Executive_Suite', 81.5, 84.5, 52.8, 54.0, 12.0, 12.8, mats.marbleAccent, { name: 'Cranes_Executive_Desk (3.0×1.2×0.8m)' });
    const craneTermMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const craneTermScreen = addWorldBox('14_Cranes_Executive_Suite', 82.4, 83.6, 53.35, 53.45, 12.82, 13.45, craneTermMat, {
      name: 'DA_M01_CraneOfficeTerminal', collide: false, interactAction: 'craneTerm'
    });
    const wallSafeDoor = addWorldBox('14_Cranes_Executive_Suite', 95.6, 95.85, 55.4, 56.6, 12.8, 14.2, mats.brushedSteel, {
      name: 'Executive_Wall_Safe', interactAction: 'wallSafe'
    });

    // Panoramic Exterior Window (12×3.8m at X 76..88m, Y 44.0m, Z 12.4..16.2m)
    addWorldBox('14_Cranes_Executive_Suite', 68.0, 76.0, 43.8, 44.1, 12.0, 17.0, mats.steelPanel, { name: 'Cranes_South_Wall_W' });
    addWorldBox('14_Cranes_Executive_Suite', 88.0, 96.0, 43.8, 44.1, 12.0, 17.0, mats.steelPanel, { name: 'Cranes_South_Wall_E' });
    addWorldBox('14_Cranes_Executive_Suite', 76.0, 82.0, 43.92, 44.0, 12.4, 16.2, mats.rainWindow, { name: 'Panoramic_Glass_Fixed_West' });
    addWorldBox('14_Cranes_Executive_Suite',82,88,43.92,44,12,17,mats.rainWindow,{name:'Panoramic_Glass_Fixed_East'});
    const escapeWindowGlass = addWorldBox('14_Cranes_Executive_Suite',96,96.18,50,54,12,16.2,mats.rainWindow,{
      name:'DA_M01_OfficeEscapeWindow_Exterior_East',colliderId:'escapeWindow',interactAction:'escapeWindow'
    });
    addPointLight('14_Cranes_Executive_Suite', 83.0, 54.0, 16.2, 0xfde68a, 32, 32);

    // ============================================================================
    // 18. LAYER 15: EXTERIOR AIRCRAFT LANDING PLATFORM (96×44m: X 0..96m, Y -44..0m, Z 0m)
    // ============================================================================
    addWorldBox('15_Aircraft_Platform_Z0', 0, 96, -44.0, 0, -1.8, 0, mats.concrete, {
      name: 'Aircraft_Landing_Platform_Deck (96×44m, Z0)', matLabel: 'Rain-Saturated Reinforced Concrete', castShadow: false
    });
    addWorldBox('15_Aircraft_Platform_Z0', 0, 96, -44.0, -43.0, 0.01, 0.05, mats.diamondPlate, { name: 'Platform_South_Edge_Plate', collide: false });
    // 1.2m Perimeter Safety Jersey Barriers (leaving gaps at LZ & Garage)
    addWorldBox('15_Aircraft_Platform_Z0', -0.4, 0, -44.0, 0, 0, 1.2, mats.concrete, { name: 'Platform_West_Safety_Barrier' });
    addWorldBox('15_Aircraft_Platform_Z0', 0, 16.0, -44.4, -44.0, 0, 1.2, mats.concrete, { name: 'Platform_South_Barrier_W' });
    addWorldBox('15_Aircraft_Platform_Z0', 48.0, 62.0, -44.4, -44.0, 0, 1.2, mats.concrete, { name: 'Platform_South_Barrier_Mid' });
    addWorldBox('15_Aircraft_Platform_Z0', 88.0, 96.0, -44.4, -44.0, 0, 1.2, mats.concrete, { name: 'Platform_South_Barrier_E' });

    // LZ-01 (32×28m at X 16..48m, Y -38..-10m) & LZ-02 (26×24m at X 62..88m, Y -36..-12m)
    addWorldBox('15_Aircraft_Platform_Z0', 16.0, 48.0, -38.0, -10.0, 0.01, 0.03, mats.hazard, { name: 'LZ01_Primary_Pad_Perimeter (32×28m)', collide: false });
    addWorldBox('15_Aircraft_Platform_Z0', 17.0, 47.0, -37.0, -11.0, 0.02, 0.04, mats.wetAsphalt, { name: 'LZ01_Primary_Pad_Core', collide: false });
    addWorldBox('15_Aircraft_Platform_Z0', 62.0, 88.0, -36.0, -12.0, 0.01, 0.03, mats.hazard, { name: 'LZ02_Secondary_Pad_Perimeter (26×24m)', collide: false });
    addWorldBox('15_Aircraft_Platform_Z0', 63.0, 87.0, -35.0, -13.0, 0.02, 0.04, mats.wetAsphalt, { name: 'LZ02_Secondary_Pad_Core', collide: false });

    // Toggleable Aircraft Clearance Placeholders (Disabled by default)
    const aircraftGhostsGroup = new THREE.Group();
    aircraftGhostsGroup.visible = false;
    layers['15_Aircraft_Platform_Z0'].group.add(aircraftGhostsGroup);
    const ghostCraft1 = new THREE.Mesh(new THREE.BoxGeometry(24, 5.2, 20), mats.glass);
    setWorldPos(ghostCraft1, 32, -24, 3.2);
    aircraftGhostsGroup.add(ghostCraft1);
    const ghostCraft2 = new THREE.Mesh(new THREE.BoxGeometry(19, 4.4, 16), mats.glass);
    setWorldPos(ghostCraft2, 75, -24, 2.8);
    aircraftGhostsGroup.add(ghostCraft2);

    // Toggleable Post-Encounter Scorch & Debris Variant
    const battleDamageGroup = new THREE.Group();
    battleDamageGroup.visible = false;
    layers['15_Aircraft_Platform_Z0'].group.add(battleDamageGroup);
    const scorch1 = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 6.2, 0.06, 16), mats.darkIron);
    setWorldPos(scorch1, 54, -26, 0.04);
    battleDamageGroup.add(scorch1);

    // ============================================================================
    // 19. LAYER 16: LOWER INDUSTRIAL STREET & VIADUCT (Z -12.0m)
    // ============================================================================
    addWorldBox('16_Lower_City_Street_Zm12', -60, 480, -140, 140, -12.6, -12.0, mats.wetAsphalt, {
      name: 'Lower_Industrial_District_Ground (Z-12.0m)', castShadow: false
    });
    for (const px of [8, 32, 56, 80, 94]) {
      for (const py of [-40, -22, -4]) {
        addWorldBox('16_Lower_City_Street_Zm12', px - 1.1, px + 1.1, py - 1.1, py + 1.1, -12.0, -1.8, mats.concrete, {
          name: `Platform_Support_Pier_X${px}_Y${py}`
        });
      }
    }
    // Distant Industrial Skyline Towers
    for (const [bx, by, bw, bd, bh] of [[-45, -75, 24, 22, 42], [15, -95, 32, 26, 54], [75, -88, 28, 24, 48], [145, -70, 34, 28, 62]]) {
      addWorldBox('16_Lower_City_Street_Zm12', bx, bx + bw, by, by + bd, -12.0, -12.0 + bh, mats.steelPanel, {
        name: `Distant_Industrial_Tower_${bx}`, collide: false
      });
    }

    // ============================================================================
    // 20. LAYER 17: PLATFORM MAINTENANCE SHELTER (12×8m) & CONTROL BOOTH (Z +3.5m)
    // ============================================================================
    addWorldBox('17_Platform_Shelter_Booth', 2.0, 14.0, -32.0, -24.0, 0.01, 0.05, mats.diamondPlate, { name: 'Maintenance_Shelter_Floor (12×8m)', collide: false });
    addWorldBox('17_Platform_Shelter_Booth', 2.0, 14.0, -32.0, -24.0, 4.2, 4.45, mats.corrugatedGray, { name: 'Maintenance_Shelter_Roof', isRoof: true });
    addWorldBox('17_Platform_Shelter_Booth', 2.0, 2.25, -32.0, -24.0, 0, 4.2, mats.steelPanel, { name: 'Maintenance_Shelter_West_Wall' });
    addWorldBox('17_Platform_Shelter_Booth', 3.0, 5.5, -31.5, -30.5, 0, 2.1, mats.brushedSteel, { name: 'Aircraft_GPU_Service_Unit' });
    // Elevated Control Booth (6×5m at X 2..8m, Y -16..-11m, Z +3.5m)
    addWorldBox('17_Platform_Shelter_Booth', 2.0, 8.0, -16.0, -11.0, 3.25, 3.5, mats.diamondPlate, { name: 'Platform_Control_Booth_Deck (Z+3.5m)' });
    addWorldBox('17_Platform_Shelter_Booth', 2.0, 8.0, -16.0, -11.0, 6.3, 6.55, mats.steelPanel, { name: 'Platform_Control_Booth_Roof', isRoof: true });
    addWorldBox('17_Platform_Shelter_Booth', 7.85, 8.0, -16.0, -11.0, 3.5, 6.3, mats.glass, { name: 'Control_Booth_Observation_Glass' });
    buildStairFlight(5.0, -22.5, 0.0, 5.0, -16.0, 3.5, 1.5, 'Control_Booth_Access_Stair', '17_Platform_Shelter_Booth');

    // ============================================================================
    // 21. LAYER 18: SOUTHERN HANGAR AIRCRAFT DOORS (24×14m, 8×6m & PERSONNEL DOORS)
    // ============================================================================
    const southBayDoorW = addWorldBox('18_South_Hangar_Doors', 34.0, 45.98, -0.32, -0.08, 0.02, 13.98, mats.steelPanelAlt, {
      name: 'DA_M02_MainHangarDoor_West (12×14m)', colliderId: 'southBayDoor', interactAction: 'southBay'
    });
    const southBayDoorE = addWorldBox('18_South_Hangar_Doors', 46.02, 58.0, -0.32, -0.08, 0.02, 13.98, mats.steelPanelAlt, {
      name: 'DA_M02_MainHangarDoor_East (12×14m)', colliderId: 'southBayDoor', interactAction: 'southBay'
    });
    const southCargoDoor = addWorldBox('18_South_Hangar_Doors', 20.0, 28.0, -0.3, -0.1, 0.02, 5.98, mats.steelPanel, {
      name: 'South_Cargo_Bay_Door (8×6m)', colliderId: 'southCargoDoor', interactAction: 'southCargo'
    });
    const southPersDoorW = addWorldBox('18_South_Hangar_Doors', 15.0, 17.0, -0.25, -0.1, 0.02, 2.8, mats.brushedSteel, {
      name: 'South_Personnel_Door_West', colliderId: 'southCargoDoor', interactAction: 'southCargo'
    });
    const southPersDoorE = addWorldBox('18_South_Hangar_Doors', 64.0, 66.0, -0.25, -0.1, 0.02, 2.8, mats.brushedSteel, {
      name: 'South_Personnel_Door_East', colliderId: 'southCargoDoor', interactAction: 'southCargo'
    });

    // ============================================================================
    // 22. LAYER 20: HOVER MOTORCYCLE GARAGE (22×14×6m: X 96..118m, Y -44..-30m, Z 0m)
    // ============================================================================
    addWorldBox('20_Hover_Motorcycle_Garage', 96.0, 118.0, -44.0, -30.0, -0.4, 0, mats.epoxyFloor, { name: 'Hover_Bike_Garage_Floor (22×14m)' });
    addWorldBox('20_Hover_Motorcycle_Garage', 96.0, 118.0, -44.0, -30.0, 6.0, 6.3, mats.corrugatedGray, { name: 'Hover_Bike_Garage_Roof (Z+6m)', isRoof: true });
    addWorldBox('20_Hover_Motorcycle_Garage', 96.0, 118.0, -44.3, -44.0, 0, 6.0, mats.steelPanel, { name: 'Garage_South_Wall' });
    addWorldBox('20_Hover_Motorcycle_Garage', 96.0, 118.0, -30.0, -29.7, 0, 6.0, mats.steelPanel, { name: 'Garage_North_Wall' });
    // East Garage Wall with 8.0×4.5m Escape Door Opening (Y: -41..-33m, Z: 0..4.5m)
    addWorldBox('20_Hover_Motorcycle_Garage', 117.7, 118.0, -44.0, -41.0, 0, 6.0, mats.steelPanel, { name: 'Garage_East_Wall_S' });
    addWorldBox('20_Hover_Motorcycle_Garage', 117.7, 118.0, -33.0, -30.0, 0, 6.0, mats.steelPanel, { name: 'Garage_East_Wall_N' });
    addWorldBox('20_Hover_Motorcycle_Garage', 117.7, 118.0, -41.0, -33.0, 4.5, 6.0, mats.steelPanel, { name: 'Garage_East_Door_Header' });

    const garageEscapeDoor = addWorldBox('20_Hover_Motorcycle_Garage', 117.8, 118.05, -41.0, -33.0, 0.02, 4.48, mats.hazard, {
      name: 'DA_M02_GarageEscapeDoor (8.0×4.5m)', colliderId: 'garageDoor', interactAction: 'garageDoor'
    });
    // 6 Vehicle Parking Bays (3.5×5.0m) & Servicing Pad
    for (let b = 0; b < 6; b++) {
      const bx = 98.5 + b * 3.1;
      addWorldBox('20_Hover_Motorcycle_Garage', bx, bx + 2.6, -42.5, -38.0, 0.01, 0.02, mats.hazard, { name: `Garage_Parking_Bay_0${b + 1}`, collide: false });
    }
    addWorldBox('20_Hover_Motorcycle_Garage', 102.5, 106.5, -38.5, -35.5, 0.01, 0.14, mats.diamondPlate, { name: 'Hover_Bike_Servicing_Pad' });
    addPointLight('20_Hover_Motorcycle_Garage', 107.0, -37.0, 5.2, 0xfef3c7, 26, 26);

    // DA_M02_HoverBikeMount (2.6m long × 0.9m wide × 1.3m tall)
    const hoverBikeGroup = new THREE.Group();
    const bikeHomePos = { x: 104.5, y: -37.0, z: 0.42, yaw: 0 };
    setWorldPos(hoverBikeGroup, bikeHomePos.x, bikeHomePos.y, bikeHomePos.z);
    layers['20_Hover_Motorcycle_Garage'].group.add(hoverBikeGroup);

    const bikeChassis = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.58, 0.72), mats.steelPanelAlt);
    bikeChassis.userData = {
      name: 'DA_M02_HoverBikeMount (2.6×0.9×1.3m)', zone: layers['20_Hover_Motorcycle_Garage'].label,
      layerId: '20_Hover_Motorcycle_Garage', matLabel: 'Carbon-Steel Hover Interceptor', interactAction: 'hoverBike'
    };
    hoverBikeGroup.add(bikeChassis);
    inspectableMeshes.push(bikeChassis);
    const bikeCanopy = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.45, 0.54), mats.smokedGlass);
    bikeCanopy.position.set(0.15, 0.45, 0);
    hoverBikeGroup.add(bikeCanopy);
    const bikeThruster = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.35, 12), mats.lightCyan);
    bikeThruster.rotation.z = Math.PI * 0.5;
    bikeThruster.position.set(-1.35, 0, 0);
    hoverBikeGroup.add(bikeThruster);
    const bikeHeadlight = new THREE.SpotLight(0x38bdf8, 22, 45, Math.PI * 0.2, 0.4, 1.2);
    bikeHeadlight.position.set(1.35, 0.2, 0);
    bikeHeadlight.target.position.set(14.0, -0.5, 0);
    hoverBikeGroup.add(bikeHeadlight);
    hoverBikeGroup.add(bikeHeadlight.target);

    // ============================================================================
    // 23. LAYER 21: DESCENDING INDUSTRIAL TRANSPORTATION RAMP (80×10m: Z 0m → Z -12.0m)
    // ============================================================================
    // Continuous 80m, 15% grade; no stair-step deck or fake X-only floor.
    addSlopeBox('21_Descending_Ramp_80m',118,198,-42,-32,0,-12,.8,'x',mats.wetAsphalt,'Descending_Ramp_Continuous_Deck');
    addSlopeBox('21_Descending_Ramp_80m',118,198,-42.4,-42,1.1,-10.9,1.1,'x',mats.hazard,'Ramp_South_Continuous_Barrier');
    addSlopeBox('21_Descending_Ramp_80m',118,198,-32,-31.6,1.1,-10.9,1.1,'x',mats.hazard,'Ramp_North_Continuous_Barrier');
    const rampSegments = 16;
    for (let i = 0; i < rampSegments; i++) {
      const t0 = i / rampSegments;
      const t1 = (i + 1) / rampSegments;
      const rx1 = 118.0 + t0 * 80.0;
      const rz = -(t0 + t1) * 0.5 * 12.0;
      // Reuse supporting piers only; deck and barriers are continuous above.
      if (i % 4 === 0) {
        addWorldBox('21_Descending_Ramp_80m', rx1, rx1 + 1.2, -41.5, -32.5, -12.0, rz - 0.8, mats.darkIron, { name: `Ramp_Steel_Bent_Pier_${i + 1}` });
      }
    }

    // ============================================================================
    // 24. LAYER 22: INDUSTRIAL ESCAPE STREET (~300m Multi-Turn Roadway & Bridges)
    // ============================================================================
    // Leg 1: Eastbound Straight (X 198..320m, Y -44..-30m, Z -12.0m)
    addWorldBox('22_Industrial_Escape_Street', 198.0, 320.0, -44.0, -30.0, -12.4, -12.0, mats.wetAsphalt, { name: 'Pursuit_Street_Leg1_East (122×14m)' });
    // Leg 2: Northbound Turn 1 (X 306..322m, Y -30..78m, Z -12.0m)
    addWorldBox('22_Industrial_Escape_Street', 306.0, 322.0, -30.0, 78.0, -12.4, -12.0, mats.wetAsphalt, { name: 'Pursuit_Street_Leg2_North (108×16m)' });
    // Leg 3: Eastbound Turn 2 Approach to Rendezvous (X 322..398m, Y 64..78m, Z -12.0m)
    addWorldBox('22_Industrial_Escape_Street', 322.0, 398.0, 64.0, 78.0, -12.4, -12.0, mats.wetAsphalt, { name: 'Pursuit_Street_Leg3_Approach (76×14m)' });
    // Elevated Skybridges (>6.8m clearance above Z -12.0m)
    addWorldBox('22_Industrial_Escape_Street', 252.0, 260.0, -56.0, -18.0, -4.8, -3.2, mats.steelPanel, { name: 'Overhead_Skybridge_01 (7.2m Clearance)' });
    addWorldBox('22_Industrial_Escape_Street', 294.0, 334.0, 22.0, 30.0, -4.8, -3.2, mats.steelPanel, { name: 'Overhead_Skybridge_02 (7.2m Clearance)' });
    // Flanking Industrial Warehouse Shells
    addWorldBox('22_Industrial_Escape_Street', 215.0, 285.0, -26.0, -6.0, -12.0, 6.0, mats.corrugatedGray, { name: 'Pursuit_Warehouse_Block_A' });
    addWorldBox('22_Industrial_Escape_Street', 326.0, 362.0, -25.0, 52.0, -12.0, 10.0, mats.steelPanel, { name: 'Pursuit_Warehouse_Block_B' });
    for (const [lx, ly] of [[230, -37], [285, -37], [314, 0], [314, 48], [360, 71]]) {
      addPointLight('22_Industrial_Escape_Street', lx, ly, -4.5, 0xf59e0b, 28, 36);
    }

    // ============================================================================
    // 25. LAYER 23: SHELTERED RENDEZVOUS LOCATION (42×36m: X 398..440m, Y 55..91m, Z -12m)
    // ============================================================================
    addWorldBox('23_Rendezvous_Location', 398.0, 440.0, 55.0, 91.0, -12.5, -12.0, mats.concrete, { name: 'DA_M02_Rendezvous_Pad (42×36m, Z-12m)' });
    addWorldBox('23_Rendezvous_Location', 398.0, 440.0, 54.4, 55.0, -12.0, -5.0, mats.steelPanel, { name: 'Rendezvous_South_Perimeter_Wall' });
    addWorldBox('23_Rendezvous_Location', 398.0, 440.0, 91.0, 91.6, -12.0, -5.0, mats.steelPanel, { name: 'Rendezvous_North_Perimeter_Wall' });
    addWorldBox('23_Rendezvous_Location', 440.0, 440.6, 55.0, 91.0, -12.0, -5.0, mats.steelPanel, { name: 'Rendezvous_East_Perimeter_Wall' });
    // Secondary Raised Command Platform (18×12m at X 420..438m, Y 76..88m, Z -10.5m)
    addWorldBox('23_Rendezvous_Location', 420.0, 438.0, 76.0, 88.0, -12.0, -10.5, mats.diamondPlate, { name: 'Rendezvous_Raised_Command_Deck (18×12m)' });
    buildStairFlight(416.5, 82.0, -12.0, 420.0, 82.0, -10.5, 2.2, 'Rendezvous_Deck_Stair', '23_Rendezvous_Location');
    addWorldBox('23_Rendezvous_Location', 428.0, 431.0, 81.0, 83.0, -10.5, -9.2, mats.brushedSteel, { name: 'Rendezvous_Encrypted_Comms_Terminal' });
    addPointLight('23_Rendezvous_Location', 418.0, 73.0, -3.5, 0x38bdf8, 42, 48);

    // ============================================================================
    // 26. LAYER 19: STORY, INFILTRATION, AERIAL ESCAPE & COMBAT MARKERS
    // ============================================================================
    const routeWaypoints = [
      toThreePos(-10, -4, 0.2), toThreePos(-10, 19.5, 0.2), toThreePos(-10, 49.5, 0.2),
      toThreePos(-8.6, 51.5, 2.3), toThreePos(8.0, 52.0, 3.3), toThreePos(18.0, 56.0, 0.2),
      toThreePos(84.5, 50.0, 0.2), toThreePos(2.8, 48.0, 7.3), toThreePos(2.0, 62.0, 7.3),
      toThreePos(34.0, 62.0, 7.3), toThreePos(34.0, 62.0, 12.1), toThreePos(83.0, 53.5, 12.1)
    ];
    const routeLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(routeWaypoints),
      new THREE.LineBasicMaterial({ color: 0x38bdf8 })
    );
    layers['19_Story_Combat_Markers'].group.add(routeLine);

    const escapePoints = [
      toThreePos(94.8,52,12),toThreePos(100,52,12.8),toThreePos(102,-24,8),toThreePos(75,-24,0)
    ];
    layers['19_Story_Combat_Markers'].group.add(
      new THREE.Line(new THREE.BufferGeometry().setFromPoints(escapePoints), new THREE.LineBasicMaterial({ color: 0xf59e0b }))
    );

    const bikeEscapePoints = [
      toThreePos(104.5, -37.0, 0.3), toThreePos(118.0, -37.0, 0.3), toThreePos(198.0, -37.0, -11.7),
      toThreePos(314.0, -37.0, -11.7), toThreePos(314.0, 71.0, -11.7), toThreePos(414.0, 71.0, -11.7)
    ];
    layers['19_Story_Combat_Markers'].group.add(
      new THREE.Line(new THREE.BufferGeometry().setFromPoints(bikeEscapePoints), new THREE.LineBasicMaterial({ color: 0x10b981 }))
    );

    const markers = [
      ['EVT_START_COURTYARD', -10, -4, 0.9, 0x38bdf8],
      ['EVT_CRANE_CONVO', 51.8, 45.5, 0.9, 0xf59e0b],
      ['DA_M02_CodefenSample', 84.5, 50.0, 1.8, 0xa855f7],
      ['DA_M01_CraneOfficeTerminal', 83.0, 53.5, 13.7, 0x38bdf8],
      ['DA_M02_PlatformLanding', 75.0, -24.0, 0.9, 0x10b981],
      ['DA_M02_HoverBikeMount', 104.5, -37.0, 1.6, 0x22d3ee],
      ['DA_M02_Rendezvous', 414.0, 71.0, -11.0, 0x10b981]
    ];
    markers.forEach(([mName, mx, my, mz, mCol]) => {
      const mMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), new THREE.MeshBasicMaterial({ color: mCol, wireframe: true }));
      setWorldPos(mMesh, mx, my, mz);
      mMesh.userData = { name: mName, zone: layers['19_Story_Combat_Markers'].label, layerId: '19_Story_Combat_Markers', matLabel: 'Campaign Event Beacon' };
      layers['19_Story_Combat_Markers'].group.add(mMesh);
      inspectableMeshes.push(mMesh);
    });
  // The authored debug routes are useful for surveying, not normal gameplay.
  layers['19_Story_Combat_Markers'].group.visible = false;
  const active = (id, value) => { for (const c of colliders) if (c.id === id) c.active = value; };
  let floor = 7.2, targetFloor = 7.2;
  // Setters are idempotent: retry/checkpoint restoration never toggles a door twice.
  function applyState(s = {}) {
    if ('entranceOpen' in s) {
      setWorldPos(doorLeafLeft, s.entranceOpen ? -12.45 : -10.65, 19.5, 1.6);
      setWorldPos(doorLeafRight, s.entranceOpen ? -7.55 : -9.35, 19.5, 1.6);
      accessStatusMat.color.setHex(s.entranceOpen ? 0x10b981 : 0xf59e0b);
      active('blastDoor', !s.entranceOpen);
    }
    if ('ventOpen' in s) {
      setWorldPos(ventGrilleGroup, s.ventOpen ? -10.6 : -8.6, 51.38, s.ventOpen ? 0.9 : 2.3);
      ventGrilleGroup.rotation.x = s.ventOpen ? 0.25 : 0;
      active('ventGrille', !s.ventOpen);
    }
    if ('disguised' in s) disguiseLockers.forEach((door, i) => {
      door.rotation.y = s.disguised ? -1.4 : 0;
      setWorldPos(door, 15.2 + i * 1.1 - (s.disguised ? .35 : 0), 59.05 - (s.disguised ? .35 : 0), 1.05);
    });
    if ('adminOpen' in s) {
      setWorldPos(adminAccessDoor, 2, s.adminOpen ? 64.5 : 62, 8.75); active('adminDoor', !s.adminOpen);
    }
    if ('adminVentOpen' in s) { adminVentGrille.visible = !s.adminVentOpen; active('adminVent', !s.adminVentOpen); }
    if ('elevatorUpper' in s) targetFloor = s.elevatorUpper ? 12 : 7.2;
    if ('officeOpen' in s) {
      setWorldPos(craneOfficeDoor, 68, s.officeOpen ? 64.2 : 61.5, 13.75); active('craneDoor', !s.officeOpen);
    }
    if ('intelDownloaded' in s) craneTermScreen.material.color.setHex(s.intelDownloaded ? 0xef4444 : 0x38bdf8);
    if ('windowOpen' in s) { escapeWindowGlass.visible = !s.windowOpen; active('escapeWindow', !s.windowOpen); }
    if ('hangarOpen' in s) {
      setWorldPos(southBayDoorW, s.hangarOpen ? 28 : 40, -.2, 7);
      setWorldPos(southBayDoorE, s.hangarOpen ? 64 : 52, -.2, 7); active('southBayDoor', !s.hangarOpen);
    }
    if ('codefenGateOpen' in s) {
      setWorldPos(codefenGate, 68, s.codefenGateOpen ? 50.2 : 46, 1.61); active('codefenGate', !s.codefenGateOpen);
    }
    if ('sampleCaseOpen' in s) sampleCaseLidGroup.rotation.x = s.sampleCaseOpen ? -1.45 : 0;
    if ('sampleCollected' in s) m2SampleCanister.visible = !s.sampleCollected;
    if ('damaged' in s) battleDamageGroup.visible = !!s.damaged;
    if ('garageOpen' in s) {
      setWorldPos(garageEscapeDoor, 117.92, -37, s.garageOpen ? 6.6 : 2.25); active('garageDoor', !s.garageOpen);
    }
  }
  function tick(dt, canMove = () => true) {
    if (!Number.isFinite(dt) || dt <= 0) return 0;
    const step = Math.sign(targetFloor - floor) * Math.min(Math.abs(targetFloor - floor), Math.min(dt, .1) * 2.2);
    // The host can veto cabin movement if a rider's destination is obstructed.
    if(step && !canMove(floor,floor+step))return 0;
    setElevatorFloor(floor + step);
    return step;
  }
  // Only restore an internally captured, legal cabin position.
  function setElevatorFloor(value) {
    if(!Number.isFinite(value)||value<7.2-1e-6||value>12+1e-6)return false;
    const next=Math.max(7.2,Math.min(12,value)),delta=next-floor;
    floor=next;
    setWorldPos(elevatorCabinGroup,34,62,floor);
    elevCollider.minZ=floor-.24; elevCollider.maxZ=floor;
    for(const c of elevatorShell){c.minZ+=delta;c.maxZ+=delta;}
    return true;
  }
  function dispose() {
    const geometries = new Set(), materials = new Set(), textures = new Set();
    root.traverse(o => {
      if (o.geometry) geometries.add(o.geometry);
      if (o.material) for (const m of [].concat(o.material)) materials.add(m);
    });
    for (const m of [...materials, ...Object.values(mats)]) {
      for (const v of Object.values(m)) if (v?.isTexture) textures.add(v);
      materials.add(m);
    }
    for (const t of Object.values(tex)) textures.add(t);
    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
    for (const t of textures) t.dispose();
    root.removeFromParent();
  }
  return {root, layers, colliders, slopeSolids, markers, toThreePos, toWorldPos, applyState, tick, setElevatorFloor, dispose,
    get elevatorFloor() { return floor; },
    bike: hoverBikeGroup, bikeHomePos: {...bikeHomePos}, escapePoints, bikeEscapePoints};
}
